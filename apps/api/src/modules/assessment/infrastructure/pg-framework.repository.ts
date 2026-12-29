import { Injectable } from '@nestjs/common';
import { certificationTier, type AdminCertificateDto, type AdminCertificationDto, type Difficulty, type FrameworkContent } from '@sysmaster/contracts';
import { Database } from '../../../shared/database.module';
import { FrameworkRepository, FrameworkRow } from '../application/framework-ports';
import { certificateStatus } from '../domain/certification';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class PgFrameworkRepository extends FrameworkRepository {
  constructor(private readonly db: Database) {
    super();
  }

  async certifications(): Promise<AdminCertificationDto[]> {
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT c.code, c.title, c.level::text AS level, d.version AS draft, p.version AS published, p.published_at,
              (SELECT count(*)::int FROM assessment.certificates k WHERE k.certification_code = c.code) AS certificates
         FROM assessment.certifications c
         LEFT JOIN assessment.certification_frameworks d ON d.certification_code = c.code AND d.status = 'draft'
         LEFT JOIN assessment.certification_frameworks p ON p.certification_code = c.code AND p.status = 'published'
        ORDER BY array_position(ARRAY['beginner','intermediate','advanced','expert'], c.level::text), c.code`,
    );
    return rows.map((r) => ({
      code: r.code, title: r.title, tier: certificationTier(r.level as Difficulty), draftVersion: r.draft,
      published: r.published ? { version: r.published, publishedAt: r.published_at.toISOString() } : null, certificates: r.certificates,
    }));
  }

  async certification(code: string) {
    const { rows } = await this.db.query<{ code: string; title: string; requiredLabs: { slug: string; title: string }[] }>(
      `SELECT c.code, c.title,
              coalesce((SELECT json_agg(json_build_object('slug', s.slug, 'title', coalesce(t.title, s.slug)) ORDER BY s.n)
                          FROM unnest(c.required_labs) WITH ORDINALITY s(slug, n)
                          LEFT JOIN labs.lab_templates t ON t.slug = s.slug), '[]') AS "requiredLabs"
         FROM assessment.certifications c WHERE c.code = $1`,
      [code],
    );
    return rows[0] ?? null;
  }

  async frameworks(code: string): Promise<FrameworkRow[]> {
    const { rows } = await this.db.query<FrameworkRow & Record<string, unknown>>(
      `SELECT f.label, f.version, f.status, f.revision, f.content, f.updated_at AS "updatedAt", u.display_name AS "updatedBy",
              f.published_at AS "publishedAt", p.display_name AS "publishedBy"
         FROM assessment.certification_frameworks f
         LEFT JOIN iam.users u ON u.id = f.updated_by
         LEFT JOIN iam.users p ON p.id = f.published_by
        WHERE f.certification_code = $1 ORDER BY f.version DESC`,
      [code],
    );
    return rows;
  }

  saveDraft(code: string, revision: number, content: FrameworkContent, by: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ label: string; revision: number }>(
        `UPDATE assessment.certification_frameworks SET content = $3, updated_by = $4, revision = revision + 1
          WHERE certification_code = $1 AND status = 'draft' AND revision = $2 RETURNING label, revision`,
        [code, revision, JSON.stringify(content), by],
      );
      if (!rows[0]) return false;
      await this.log(tx, by, 'assessment.framework_draft_saved', rows[0].label, { revision: rows[0].revision });
      return true;
    });
  }

  async createDraft(code: string, by: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        const { rows } = await tx.query<{ label: string }>(
          `INSERT INTO assessment.certification_frameworks (certification_code, version, status, content, updated_by)
           SELECT certification_code, version + 1, 'draft', content, $2 FROM assessment.certification_frameworks
            WHERE certification_code = $1 ORDER BY version DESC LIMIT 1
           RETURNING label`,
          [code, by],
        );
        if (!rows[0]) return false;
        await this.log(tx, by, 'assessment.framework_draft_created', rows[0].label, {});
        return true;
      });
    } catch (err) {
      // Un brouillon existe déjà (index unique partiel), ou deux demandes en même temps.
      if ((err as { code?: string }).code === '23505') return false;
      throw err;
    }
  }

  publish(code: string, revision: number, by: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const draft = await tx.query<{ id: string; label: string }>(
        `SELECT id, label FROM assessment.certification_frameworks
          WHERE certification_code = $1 AND status = 'draft' AND revision = $2 FOR UPDATE`,
        [code, revision],
      );
      if (!draft.rows[0]) return false;
      const old = await tx.query<{ label: string }>(
        `UPDATE assessment.certification_frameworks SET status = 'retired' WHERE certification_code = $1 AND status = 'published' RETURNING label`,
        [code],
      );
      await tx.query(
        `UPDATE assessment.certification_frameworks SET status = 'published', published_by = $2, published_at = now() WHERE id = $1`,
        [draft.rows[0].id, by],
      );
      await this.log(tx, by, 'assessment.framework_published', draft.rows[0].label, { replaces: old.rows[0]?.label ?? null, revision });
      return true;
    });
  }

  async certificates(q: string, limit: number, offset: number): Promise<AdminCertificateDto[]> {
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT k.serial, k.holder_name, k.certification_code, c.title, k.issued_at, k.expires_at, k.revoked_at, k.revoke_reason, k.framework_version
         FROM assessment.certificates k JOIN assessment.certifications c ON c.code = k.certification_code
        WHERE $1 = '' OR strpos(upper(k.serial), upper($1)) > 0 OR strpos(lower(k.holder_name), lower($1)) > 0
        ORDER BY k.issued_at DESC, k.serial LIMIT $2 OFFSET $3`,
      [q, limit, offset],
    );
    const now = new Date();
    return rows.map((r) => ({
      serial: r.serial, holderName: r.holder_name, certification: { code: r.certification_code, title: r.title },
      issuedAt: r.issued_at.toISOString(), expiresAt: r.expires_at?.toISOString() ?? null,
      status: certificateStatus({ serial: r.serial, revokedAt: r.revoked_at, expiresAt: r.expires_at }, now), revokeReason: r.revoke_reason, frameworkVersion: r.framework_version,
    }));
  }

  private async log(tx: Tx, by: string, action: string, label: string, metadata: Record<string, unknown>): Promise<void> {
    await tx.query(
      `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, $2, 'certification_framework', $3, $4)`,
      [by, action, label, JSON.stringify(metadata)],
    );
  }
}
