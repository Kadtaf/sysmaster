import { Injectable } from '@nestjs/common';
import { LabContentSchema, type ContentIssue, type LabContent } from '@sysmaster/contracts';
import type { PoolClient } from 'pg';
import { Database } from '../../../shared/database.module';
import { LabRehearsal } from '../../labs/application/rehearsal';
import { RuntimeBusyError } from '../../labs/application/runtime';
import { ContentKindAdapter, KeyTakenError, Schema } from '../application/ports';
import { labIssues, rehearsalIssues } from '../domain/lab-rules';
import { isUniqueViolation } from './pg-revision.repository';

/** Machine de départ d'un nouveau lab : un serveur minimal, à mettre en panne. */
const BLANK_MACHINE: LabContent['machine'] = {
  hostname: 'web01',
  cwd: '/root',
  clock: '2026-01-15T09:00:00.000Z',
  nextPid: 1200,
  dirs: ['/etc', '/root', '/tmp', '/var', '/var/log'],
  files: { '/var/log/syslog': { size: 1048576, content: '' } },
  mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 21474836480, baseUsedBytes: 5368709120 }],
  services: {},
};

/**
 * Labs (schéma labs) : énoncé, indices, solution, et la machine en panne, simulée (JSON et
 * validateurs) ou réelle (image, scripts de panne et de vérification, répétés avant publication).
 */
@Injectable()
export class LabKindAdapter implements ContentKindAdapter<LabContent> {
  readonly kind = 'lab' as const;
  readonly schema: Schema<LabContent> = LabContentSchema;
  readonly noun = 'lab';
  readonly publishedEvent = 'labs.lab.published.v1';

  constructor(private readonly db: Database, private readonly rehearsal: LabRehearsal) {}

  blank = (): LabContent => ({
    runtime: 'simulation', slug: '', title: '', category: 'linux', difficulty: 'beginner', ttlMinutes: 60, briefMd: '', objectives: [], hints: [],
    solutionMd: '', machine: structuredClone(BLANK_MACHINE), validators: [], walkthrough: [],
  });
  key = (c: LabContent) => c.slug;
  title = (c: LabContent) => c.title;

  async issues(c: LabContent, targetId: string | null = null): Promise<ContentIssue[]> {
    const issues = labIssues(c);
    if (targetId) {
      // Les sessions en cours et l'historique dépendent du type de machine : il ne change pas une fois publié.
      const { rows } = await this.db.query<{ runtime: string }>(`SELECT runtime FROM labs.lab_templates WHERE id = $1`, [targetId]);
      if (rows[0] && rows[0].runtime !== c.runtime) {
        issues.push({ field: 'runtime', message: 'Le type de machine d’un lab publié ne change pas : créez un nouveau lab.' });
      }
    }
    return issues;
  }

  /** Lab sur machine réelle : répété sur une vraie machine (panne, démarche de référence, vérifications). */
  async verify(c: LabContent): Promise<ContentIssue[]> {
    if (c.runtime !== 'container' || !c.container) return [];
    if (!this.rehearsal.enabled) {
      return [{ field: 'runtime', message: 'Un lab sur machine réelle se vérifie sur une vraie machine, et la plateforme n’en lance pas (réglage labs.real). Il peut rester en brouillon.' }];
    }
    try {
      const report = await this.rehearsal.run({
        slug: c.slug, imageRef: c.container.imageRef, setup: c.container.setup.map((s) => s.script), checks: c.container.checks, walkthrough: c.walkthrough,
      });
      return rehearsalIssues(report);
    } catch (e) {
      if (e instanceof RuntimeBusyError) return [{ field: 'runtime', message: 'Toutes les machines de lab sont occupées : réessayez dans quelques minutes.' }];
      return [{ field: 'container', message: `La machine n’a pas pu être préparée : ${String(e instanceof Error ? e.message : e).slice(0, 300)}` }];
    }
  }

  async reservedTo(labId: string): Promise<string | null> {
    const { rows } = await this.db.query<{ seller_id: string }>(
      `SELECT seller_id FROM billing.marketplace_products WHERE lab_id = $1 AND status IN ('pending', 'published', 'retired')`, [labId],
    );
    return rows[0]?.seller_id ?? null;
  }

  async published(slug: string): Promise<{ targetId: string; content: LabContent } | null> {
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT id, slug, title, category, difficulty::text AS difficulty, ttl_minutes, brief_md, objectives, hints, solution_md, simulation,
              runtime, image_ref, walkthrough,
              (SELECT coalesce(json_agg(json_build_object('name', f.name, 'script', f.inject_script) ORDER BY f.position, f.name), '[]')
                 FROM labs.fault_scenarios f WHERE f.template_id = lab_templates.id) AS setup,
              (SELECT coalesce(json_agg(json_build_object('description', v.description, 'script', v.check_script) ORDER BY v.position, v.description), '[]')
                 FROM labs.validators v WHERE v.template_id = lab_templates.id) AS checks
         FROM labs.lab_templates WHERE slug = $1 AND status = 'published' AND runtime IN ('simulation', 'container')`,
      [slug],
    );
    const r = rows[0];
    if (!r) return null;
    const hints = (r.hints as unknown[]).map((h) => (typeof h === 'string' ? h : String((h as { text?: string }).text ?? '')));
    const common = {
      slug: r.slug, title: r.title, category: r.category, difficulty: r.difficulty, ttlMinutes: r.ttl_minutes,
      briefMd: r.brief_md, objectives: r.objectives, hints, solutionMd: r.solution_md ?? '',
    };
    if (r.runtime === 'container') {
      return {
        targetId: r.id,
        content: {
          ...common, runtime: 'container', container: { imageRef: r.image_ref, setup: r.setup, checks: r.checks },
          machine: structuredClone(BLANK_MACHINE), validators: [], walkthrough: r.walkthrough ?? [],
        },
      };
    }
    return {
      targetId: r.id,
      content: {
        ...common, runtime: 'simulation',
        machine: r.simulation.machine, validators: r.simulation.validators, walkthrough: r.simulation.walkthrough ?? [],
      },
    };
  }

  /** Un lab publié qui sert de modèle de forme au générateur : de la même catégorie si possible. */
  async example(category: string): Promise<LabContent | null> {
    const { rows } = await this.db.query<{ slug: string }>(
      `SELECT slug FROM labs.lab_templates WHERE status = 'published' AND runtime = 'simulation'
        ORDER BY (category = $1) DESC, created_at LIMIT 1`,
      [category],
    );
    return rows[0] ? ((await this.published(rows[0].slug))?.content ?? null) : null;
  }

  async apply(tx: PoolClient, c: LabContent, targetId: string | null): Promise<string> {
    const real = c.runtime === 'container' && c.container;
    const params = [
      c.slug, c.title, c.category, c.difficulty, c.briefMd, c.objectives, JSON.stringify(c.hints.map((text) => ({ text }))),
      c.solutionMd, c.ttlMinutes,
      real ? null : JSON.stringify({ machine: c.machine, validators: c.validators, walkthrough: c.walkthrough }),
      real ? 'container' : 'simulation', real ? c.container!.imageRef : null, real ? c.walkthrough : [],
    ];
    let id: string;
    try {
      if (targetId) {
        await tx.query(
          `UPDATE labs.lab_templates SET slug = $1, title = $2, category = $3, difficulty = $4::platform.difficulty, brief_md = $5,
                  objectives = $6, hints = $7, solution_md = $8, ttl_minutes = $9, simulation = $10, runtime = $11, image_ref = $12,
                  walkthrough = $13, status = 'published', updated_at = now()
            WHERE id = $14`,
          [...params, targetId],
        );
        id = targetId;
      } else {
        const { rows } = await tx.query<{ id: string }>(
          `INSERT INTO labs.lab_templates (slug, title, category, difficulty, brief_md, objectives, hints, solution_md, ttl_minutes, simulation,
                                           runtime, image_ref, walkthrough, status)
           VALUES ($1, $2, $3, $4::platform.difficulty, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'published') RETURNING id`,
          params,
        );
        id = rows[0].id;
      }
    } catch (err) {
      if (isUniqueViolation(err, 'lab_templates_slug_key')) throw new KeyTakenError();
      throw err;
    }
    // Scripts de la machine réelle, dans l'ordre (vides pour un lab simulé).
    await tx.query(`DELETE FROM labs.fault_scenarios WHERE template_id = $1`, [id]);
    await tx.query(`DELETE FROM labs.validators WHERE template_id = $1`, [id]);
    if (real) {
      for (const [i, f] of c.container!.setup.entries()) {
        await tx.query(`INSERT INTO labs.fault_scenarios (template_id, name, position, inject_script) VALUES ($1, $2, $3, $4)`, [id, f.name, i + 1, f.script]);
      }
      for (const [i, v] of c.container!.checks.entries()) {
        await tx.query(`INSERT INTO labs.validators (template_id, position, description, check_script) VALUES ($1, $2, $3, $4)`, [id, i + 1, v.description, v.script]);
      }
    }
    return id;
  }
}
