import { Injectable } from '@nestjs/common';
import type { CommandSummary, ContentLocale } from '@sysmaster/contracts';
import { Database } from '../../../shared/database.module';
import { CommandReadRepository, CommandRecord } from '../application/ports';
import { applyTranslation, translationInfo, type CommandTranslationContent } from '../domain/translation';

const summaryColumns = (t = 'kb.commands') =>
  `${t}.slug, ${t}.name, ${t}.platform::text AS platform, ${t}.summary, ${t}.difficulty::text AS difficulty, ${t}.risk_level::text AS "riskLevel"`;

/** Traductions disponibles : seulement l'anglais (le français est la fiche elle-même). */
const translated = (locale: ContentLocale) => (locale === 'fr' ? null : locale);

@Injectable()
export class PgCommandReadRepository extends CommandReadRepository {
  constructor(private readonly db: Database) {
    super();
  }

  /** En anglais, la recherche porte aussi sur la traduction (« disk full » trouve df et du). */
  async search(q: string | undefined, platform: string | undefined, limit: number, locale: ContentLocale): Promise<CommandSummary[]> {
    const { rows } = await this.db.query<CommandSummary & Record<string, unknown>>(
      `SELECT ${summaryColumns('c')}, t.content->>'summary' AS "translatedSummary"
         FROM kb.commands c
         LEFT JOIN kb.command_translations t ON t.command_id = c.id AND t.locale = $4
        WHERE c.status = 'published'
          AND ($1::text IS NULL OR c.search_vector @@ websearch_to_tsquery('kb.fr', $1)
               OR t.search_vector @@ websearch_to_tsquery('english', $1)
               OR c.name % $1 OR c.name ILIKE '%' || $1 || '%')
          AND ($2::text IS NULL OR c.platform::text = $2)
        ORDER BY CASE WHEN $1::text IS NULL THEN 0
                      ELSE -(ts_rank(c.search_vector, websearch_to_tsquery('kb.fr', $1))
                             + coalesce(ts_rank(t.search_vector, websearch_to_tsquery('english', $1)), 0)) END, c.name
        LIMIT $3`,
      [q ?? null, platform ?? null, limit, translated(locale)],
    );
    return rows.map(({ translatedSummary, ...c }) => ({
      ...c,
      summary: (translatedSummary as string | null) || c.summary,
      contentLocale: translatedSummary ? locale : 'fr',
    }));
  }

  async findBySlug(slug: string, locale: ContentLocale): Promise<CommandRecord | null> {
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT c.id, ${summaryColumns('c')},
              c.shell, c.history, c.internals, c.syntax, c.why, c.when_to_use, c.context,
              c.best_practices, c.common_errors, c.risks, c.requires_admin, c.updated_at,
              t.content AS tr_content, t.reviewed AS tr_reviewed, t.source_updated_at AS tr_source_updated_at
         FROM kb.commands c
         LEFT JOIN kb.command_translations t ON t.command_id = c.id AND t.locale = $2
        WHERE c.slug = $1 AND c.status = 'published'`,
      [slug, translated(locale)],
    );
    const c = rows[0];
    if (!c) return null;

    const [params, examples, alternatives, sources] = await Promise.all([
      this.db.query<Record<string, any>>(
        `SELECT flag, description, risk_level::text AS "riskLevel" FROM kb.command_parameters WHERE command_id = $1 ORDER BY position`,
        [c.id],
      ),
      this.db.query<Record<string, any>>(
        `SELECT title, code, explanation, is_real_case AS "isRealCase" FROM kb.command_examples WHERE command_id = $1 ORDER BY position`,
        [c.id],
      ),
      this.db.query<Record<string, any>>(
        `SELECT a.slug, a.name, ca.note FROM kb.command_alternatives ca
           JOIN kb.commands a ON a.id = ca.alternative_id WHERE ca.command_id = $1 ORDER BY a.name`,
        [c.id],
      ),
      this.db.query<Record<string, any>>(
        `SELECT s.title, s.url, s.publisher FROM kb.command_sources cs
           JOIN kb.sources s ON s.id = cs.source_id WHERE cs.command_id = $1 ORDER BY s.title`,
        [c.id],
      ),
    ]);

    const fr: CommandRecord = {
      slug: c.slug,
      name: c.name,
      platform: c.platform,
      summary: c.summary,
      difficulty: c.difficulty,
      riskLevel: c.riskLevel,
      shell: c.shell,
      history: c.history,
      internals: c.internals,
      syntax: c.syntax,
      why: c.why,
      whenToUse: c.when_to_use,
      context: c.context,
      bestPractices: c.best_practices,
      commonErrors: c.common_errors,
      risks: c.risks,
      requiresAdmin: c.requires_admin,
      parameters: params.rows as CommandRecord['parameters'],
      examples: examples.rows as CommandRecord['examples'],
      alternatives: alternatives.rows as CommandRecord['alternatives'],
      sources: sources.rows as CommandRecord['sources'],
      contentLocale: 'fr',
      translation: null,
    };
    if (!c.tr_content) return fr;
    return {
      ...applyTranslation(fr, c.tr_content as CommandTranslationContent),
      contentLocale: locale,
      translation: translationInfo(c.tr_reviewed, c.tr_source_updated_at, c.updated_at),
    };
  }
}
