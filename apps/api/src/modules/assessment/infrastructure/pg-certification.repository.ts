import { Injectable } from '@nestjs/common';
import type { CertificateLocale } from '@sysmaster/contracts';
import { Database } from '../../../shared/database.module';
import {
  CertificationRepository, CertificationRow, ExamSession, NewCertificate, StoredCertificate, UserCertState,
} from '../application/certification-ports';
import type { KeyedQuestion } from '../domain/scoring';
import { NOT_PRACTICE_ONLY, NOT_SOLD } from './bank.sql';

const BANK = `x.reviewed AND x.type IN ('single', 'multiple') AND x.platform = ANY(c.exam_platforms)
  AND (cardinality(c.exam_difficulties) = 0 OR x.difficulty = ANY(c.exam_difficulties)) AND ${NOT_SOLD} AND ${NOT_PRACTICE_ONLY}`;

/** Référentiel joint sous l'alias f, ou NULL. */
const FRAMEWORK = `CASE WHEN f.label IS NULL THEN NULL ELSE json_build_object('label', f.label, 'version', f.version, 'content', f.content) END AS framework`;

/**
 * Certificats avec leur certification. `locale` : expression SQL de la langue de l'intitulé et de
 * la description (traduits s'ils existent, sinon en français). Labs évalués : ceux signés avec le
 * certificat (v2), sinon ceux qu'exige la certification (ancien certificat v1).
 */
function certSelect(locale: string): string {
  return `
  SELECT k.id, k.serial, k.certification_code AS code, coalesce(tr.title, c.title) AS title, coalesce(tr.description, c.description) AS description,
         c.level::text AS level, k.user_id, k.holder_name, k.holder_name_public,
         k.issued_at, k.expires_at, k.revoked_at, k.revoke_reason, k.signature,
         k.signature_format, k.key_id, k.exam_session_id, k.score, k.pass_score, k.validated_labs, k.framework_version,
         coalesce((SELECT json_agg(json_build_object('slug', s.slug, 'title', coalesce(t.title, s.slug)) ORDER BY s.n)
                     FROM unnest(coalesce(k.validated_labs, c.required_labs)) WITH ORDINALITY s(slug, n)
                     LEFT JOIN labs.lab_templates t ON t.slug = s.slug), '[]') AS evaluated_labs,
         ${FRAMEWORK}
    FROM assessment.certificates k JOIN assessment.certifications c ON c.code = k.certification_code
    LEFT JOIN assessment.certification_translations tr ON tr.certification_code = c.code AND tr.locale = ${locale}
    LEFT JOIN assessment.certification_frameworks f ON f.label = k.framework_version`;
}
const CERT_SELECT = certSelect(`'fr'`);

function toCertificate(r: Record<string, any>): StoredCertificate {
  return {
    id: r.id, serial: r.serial, code: r.code, title: r.title, description: r.description, level: r.level, userId: r.user_id,
    holderName: r.holder_name, holderNamePublic: r.holder_name_public,
    issuedAt: r.issued_at, expiresAt: r.expires_at, revokedAt: r.revoked_at, revokeReason: r.revoke_reason, signature: r.signature,
    signatureFormat: r.signature_format, keyId: r.key_id, examSessionId: r.exam_session_id, score: r.score, passScore: r.pass_score,
    validatedLabs: r.validated_labs, frameworkVersion: r.framework_version, evaluatedLabs: r.evaluated_labs, framework: r.framework,
  };
}

function toSession(r: Record<string, any>): ExamSession {
  return {
    id: r.id, code: r.certification_code, userId: r.user_id, questionIds: r.question_ids,
    startedAt: r.started_at, deadlineAt: r.deadline_at, submittedAt: r.submitted_at, frameworkVersion: r.framework_version,
  };
}

@Injectable()
export class PgCertificationRepository extends CertificationRepository {
  constructor(private readonly db: Database) {
    super();
  }

  /** Catalogue, avec l'intitulé et la description traduits s'ils existent (sinon en français). */
  private async rows(code: string | null, locale: CertificateLocale): Promise<CertificationRow[]> {
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT c.code, coalesce(tr.title, c.title) AS title, coalesce(tr.description, c.description) AS description, c.level::text AS level, c.validity_months, c.price_cents, c.exam_question_count,
              c.exam_time_limit_s, c.pass_score, c.retry_after_hours, c.labs_without_hints,
              (SELECT count(*)::int FROM assessment.questions x WHERE ${BANK}) AS bank_size,
              coalesce((SELECT json_agg(json_build_object('slug', s.slug, 'title', coalesce(t.title, s.slug)) ORDER BY s.n)
                          FROM unnest(c.required_labs) WITH ORDINALITY s(slug, n)
                          LEFT JOIN labs.lab_templates t ON t.slug = s.slug), '[]') AS labs,
              coalesce((SELECT json_agg(json_build_object('code', p.code, 'title', p.title) ORDER BY s.n)
                          FROM unnest(c.prerequisites) WITH ORDINALITY s(code, n)
                          JOIN assessment.certifications p ON p.code = s.code), '[]') AS prerequisites,
              ${FRAMEWORK}
         FROM assessment.certifications c
         LEFT JOIN assessment.certification_translations tr ON tr.certification_code = c.code AND tr.locale = $2
         LEFT JOIN assessment.certification_frameworks f ON f.certification_code = c.code AND f.status = 'published'
        WHERE $1::text IS NULL OR c.code = $1
        ORDER BY array_position(ARRAY['beginner','intermediate','advanced','expert'], c.level::text), c.code`,
      [code, locale],
    );
    return rows.map((r) => ({
      code: r.code, title: r.title, description: r.description, level: r.level, validityMonths: r.validity_months, priceCents: r.price_cents,
      questionCount: r.exam_question_count, timeLimitS: r.exam_time_limit_s, passScore: r.pass_score, retryAfterHours: r.retry_after_hours,
      bankSize: r.bank_size, labs: r.labs, labsWithoutHints: r.labs_without_hints, prerequisites: r.prerequisites, framework: r.framework,
    }));
  }

  list(locale: CertificateLocale = 'fr'): Promise<CertificationRow[]> {
    return this.rows(null, locale);
  }

  async find(code: string, locale: CertificateLocale = 'fr'): Promise<CertificationRow | null> {
    return (await this.rows(code.toUpperCase(), locale))[0] ?? null;
  }

  async userState(userId: string): Promise<UserCertState> {
    const [labs, certs, failures, open] = await Promise.all([
      this.db.query<{ slug: string; unaided: boolean }>(
        `SELECT t.slug, bool_or(i.hints_used = 0) AS unaided FROM labs.instances i JOIN labs.lab_templates t ON t.id = i.template_id
          WHERE i.user_id = $1 AND i.status = 'solved' GROUP BY t.slug`,
        [userId],
      ),
      this.db.query<Record<string, any>>(`${CERT_SELECT} WHERE k.user_id = $1 ORDER BY k.issued_at`, [userId]),
      this.db.query<{ code: string; at: Date }>(
        `SELECT certification_code AS code, max(submitted_at) AS at FROM assessment.exam_sessions
          WHERE user_id = $1 AND submitted_at IS NOT NULL AND NOT passed GROUP BY certification_code`,
        [userId],
      ),
      this.db.query<{ id: string; code: string; deadline_at: Date }>(
        `SELECT id, certification_code AS code, deadline_at FROM assessment.exam_sessions WHERE user_id = $1 AND submitted_at IS NULL`,
        [userId],
      ),
    ]);
    return {
      solvedLabs: new Set(labs.rows.map((r) => r.slug)),
      unaidedLabs: new Set(labs.rows.filter((r) => r.unaided).map((r) => r.slug)),
      // Le plus récent l'emporte (ORDER BY issued_at).
      certificates: new Map(certs.rows.map((r) => [r.code as string, toCertificate(r)])),
      lastFailures: new Map(failures.rows.map((r) => [r.code, r.at])),
      openSessions: new Map(open.rows.map((r) => [r.code, { id: r.id, deadlineAt: r.deadline_at }])),
    };
  }

  async startSession(userId: string, c: CertificationRow): Promise<ExamSession | null> {
    try {
      const { rows } = await this.db.query<Record<string, any>>(
        `INSERT INTO assessment.exam_sessions (certification_code, user_id, question_ids, deadline_at, framework_version)
         SELECT c.code, $2, ARRAY(SELECT x.id FROM assessment.questions x WHERE ${BANK} ORDER BY random() LIMIT c.exam_question_count),
                now() + make_interval(secs => c.exam_time_limit_s),
                (SELECT f.label FROM assessment.certification_frameworks f WHERE f.certification_code = c.code AND f.status = 'published')
           FROM assessment.certifications c WHERE c.code = $1
         RETURNING *`,
        [c.code, userId],
      );
      return rows[0] ? toSession(rows[0]) : null;
    } catch (err) {
      if ((err as { code?: string }).code === '23505') return null;
      throw err;
    }
  }

  async session(id: string): Promise<ExamSession | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { rows } = await this.db.query<Record<string, any>>(`SELECT * FROM assessment.exam_sessions WHERE id = $1`, [id]);
    return rows[0] ? toSession(rows[0]) : null;
  }

  async questions(ids: string[]) {
    const { rows } = await this.db.query<{ id: string; type: 'single' | 'multiple'; promptMd: string; choices: { id: string; text: string }[] }>(
      `SELECT x.id, x.type, x.prompt_md AS "promptMd", x.choices
         FROM unnest($1::uuid[]) WITH ORDINALITY s(id, n) JOIN assessment.questions x ON x.id = s.id ORDER BY s.n`,
      [ids],
    );
    return rows;
  }

  async key(ids: string[]): Promise<KeyedQuestion[]> {
    const { rows } = await this.db.query<{ id: string; answer: string[]; explanation: string }>(
      `SELECT x.id, CASE jsonb_typeof(x.answer) WHEN 'array' THEN x.answer ELSE jsonb_build_array(x.answer) END AS answer, x.explanation
         FROM unnest($1::uuid[]) WITH ORDINALITY s(id, n) JOIN assessment.questions x ON x.id = s.id ORDER BY s.n`,
      [ids],
    );
    return rows;
  }

  submit(
    s: ExamSession,
    result: { answers: Record<string, string[]>; integrity: Record<string, number>; score: number; passed: boolean },
    cert: NewCertificate | null,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rowCount } = await tx.query(
        `UPDATE assessment.exam_sessions SET submitted_at = now(), score = $2, passed = $3, answers = $4, integrity = $5
          WHERE id = $1 AND submitted_at IS NULL`,
        [s.id, result.score, result.passed, JSON.stringify(result.answers), JSON.stringify(result.integrity)],
      );
      if (rowCount !== 1) return false;
      if (cert) {
        // L'identifiant est choisi avant la signature : il fait partie du contenu signé (v2).
        const { rows } = await tx.query<{ id: string }>(
          `INSERT INTO assessment.certificates (id, serial, certification_code, user_id, holder_name, exam_session_id, score, issued_at, expires_at,
                                                signature, signature_format, key_id, pass_score, validated_labs, framework_version)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'SM-CERT-v2', $11, $12, $13, $14) RETURNING id`,
          [cert.id, cert.serial, s.code, s.userId, cert.holderName, s.id, cert.score, cert.issuedAt, cert.expiresAt,
            cert.signature, cert.keyId, cert.passScore, cert.validatedLabs, cert.frameworkVersion],
        );
        await tx.query(
          `INSERT INTO platform.outbox_events (aggregate, aggregate_id, type, payload)
           VALUES ('assessment.certificate', $1, 'assessment.certificate.issued.v1', $2)`,
          [rows[0].id, JSON.stringify({ certificateId: rows[0].id, serial: cert.serial, certificationCode: s.code, userId: s.userId, score: cert.score })],
        );
      }
      return true;
    });
  }

  async certificate(serial: string, locale: CertificateLocale = 'fr'): Promise<StoredCertificate | null> {
    const { rows } = await this.db.query<Record<string, any>>(`${certSelect('$2')} WHERE k.serial = $1`, [serial, locale]);
    return rows[0] ? toCertificate(rows[0]) : null;
  }

  async mine(userId: string, locale: CertificateLocale = 'fr'): Promise<StoredCertificate[]> {
    const { rows } = await this.db.query<Record<string, any>>(`${certSelect('$2')} WHERE k.user_id = $1 ORDER BY k.issued_at DESC`, [userId, locale]);
    return rows.map(toCertificate);
  }

  setHolderNamePublic(serial: string, userId: string, holderNamePublic: boolean): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      // Seul le titulaire décide ; un numéro qui n'est pas le sien ne change rien.
      const { rows } = await tx.query<{ id: string; was: boolean }>(
        `SELECT id, holder_name_public AS was FROM assessment.certificates WHERE serial = $1 AND user_id = $2 FOR UPDATE`,
        [serial, userId],
      );
      if (!rows[0]) return false;
      if (rows[0].was === holderNamePublic) return true;
      await tx.query(`UPDATE assessment.certificates SET holder_name_public = $2 WHERE id = $1`, [rows[0].id, holderNamePublic]);
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata)
         VALUES ($1, 'assessment.certificate_name_visibility', 'certificate', $2, $3)`,
        [userId, serial, JSON.stringify({ certificateId: rows[0].id, holderNamePublic })],
      );
      return true;
    });
  }

  async passportToken(userId: string): Promise<string | null> {
    const { rows } = await this.db.query<{ token: string }>(`SELECT token FROM assessment.skill_passports WHERE user_id = $1`, [userId]);
    return rows[0]?.token ?? null;
  }

  setPassport(userId: string, token: string | null): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      const { rowCount } = token
        ? await tx.query(`INSERT INTO assessment.skill_passports (user_id, token) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`, [userId, token])
        : await tx.query(`DELETE FROM assessment.skill_passports WHERE user_id = $1`, [userId]);
      if (rowCount) {
        // Le jeton n'est pas recopié dans le journal : il donne accès à la page.
        await tx.query(
          `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata)
           VALUES ($1::uuid, 'assessment.skill_passport_visibility', 'skill_passport', $1::text, $2)`,
          [userId, JSON.stringify({ enabled: token !== null })],
        );
      }
      const { rows } = await tx.query<{ token: string }>(`SELECT token FROM assessment.skill_passports WHERE user_id = $1`, [userId]);
      return rows[0]?.token ?? null;
    });
  }

  async passportOwner(token: string): Promise<string | null> {
    const { rows } = await this.db.query<{ user_id: string }>(
      `SELECT p.user_id FROM assessment.skill_passports p JOIN iam.users u ON u.id = p.user_id WHERE p.token = $1 AND u.status = 'active'`,
      [token],
    );
    return rows[0]?.user_id ?? null;
  }

  revoke(serial: string, by: string, reason: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ id: string; certification_code: string }>(
        `UPDATE assessment.certificates SET revoked_at = now(), revoke_reason = $3, revoked_by = $2
          WHERE serial = $1 AND revoked_at IS NULL RETURNING id, certification_code`,
        [serial, by, reason],
      );
      if (!rows[0]) return false;
      // Trace de l'action sensible : qui, quoi, pourquoi. Rien n'est supprimé.
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata)
         VALUES ($1, 'assessment.certificate_revoked', 'certificate', $2, $3)`,
        [by, serial, JSON.stringify({ certificateId: rows[0].id, certificationCode: rows[0].certification_code, reason })],
      );
      return true;
    });
  }
}
