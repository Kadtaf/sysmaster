import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import type { CommandTranslationContent } from '../src/modules/knowledge/domain/translation';

/**
 * Fiches traduites (seed 019) : chaque traduction suit sa fiche française, ligne pour ligne,
 * et l'API sert la version anglaise selon Accept-Language.
 */
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

interface Row {
  slug: string;
  content: CommandTranslationContent;
  history: string | null;
  internals: string | null;
  context: string | null;
  best_practices: string[];
  common_errors: unknown[];
  risks: unknown[];
  parameters: number;
  examples: number;
  alternatives: string[];
}

describeDb('Fiches en anglais (e2e, PostgreSQL)', () => {
  let app: INestApplication;
  let pool: Pool;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
  });

  it('chaque traduction a autant de lignes que la fiche française, et les mêmes textes à traduire', async () => {
    const { rows } = await pool.query<Row>(`
      SELECT c.slug, t.content, c.history, c.internals, c.context, c.best_practices, c.common_errors, c.risks,
             (SELECT count(*)::int FROM kb.command_parameters p WHERE p.command_id = c.id) AS parameters,
             (SELECT count(*)::int FROM kb.command_examples e WHERE e.command_id = c.id) AS examples,
             ARRAY(SELECT a.slug FROM kb.command_alternatives ca JOIN kb.commands a ON a.id = ca.alternative_id
                    WHERE ca.command_id = c.id) AS alternatives
        FROM kb.command_translations t JOIN kb.commands c ON c.id = t.command_id
       WHERE t.locale = 'en' AND c.status = 'published'`);
    expect(rows.length).toBeGreaterThan(0);

    const issues: string[] = [];
    for (const r of rows) {
      const t = r.content;
      const len = (name: string, fr: number, en: unknown[] | undefined) => {
        if ((en?.length ?? 0) !== fr) issues.push(`${r.slug} : ${name} ${en?.length ?? 0} au lieu de ${fr}`);
      };
      for (const field of ['summary', 'syntax', 'why', 'whenToUse'] as const) if (!t[field]) issues.push(`${r.slug} : ${field} manquant`);
      for (const field of ['history', 'internals', 'context'] as const) if (r[field] && !t[field]) issues.push(`${r.slug} : ${field} manquant`);
      len('bestPractices', r.best_practices.length, t.bestPractices);
      len('commonErrors', r.common_errors.length, t.commonErrors);
      len('risks', r.risks.length, t.risks);
      len('parameters', r.parameters, t.parameters);
      len('examples', r.examples, t.examples);
      const alt = Object.keys(t.alternatives ?? {});
      if (alt.length !== r.alternatives.length || alt.some((s) => !r.alternatives.includes(s))) issues.push(`${r.slug} : alternatives ${alt.join(', ')}`);
      // Une phrase oubliée en français se voit à ses mots courants (les noms propres gardent leurs accents).
      if (/\b(les|des|une|est|pour|avec|dans|qui|sur|pas)\b/i.test(JSON.stringify({ ...t, commonErrors: t.commonErrors?.map(({ cause, fix }) => ({ cause, fix })) }))) {
        issues.push(`${r.slug} : texte resté en français`);
      }
    }
    expect(issues).toEqual([]);
  });

  it('chaque fiche publiée a sa traduction anglaise', async () => {
    const { rows } = await pool.query<{ slug: string }>(`
      SELECT c.slug FROM kb.commands c
       WHERE c.status = 'published'
         AND NOT EXISTS (SELECT 1 FROM kb.command_translations t WHERE t.command_id = c.id AND t.locale = 'en')
       ORDER BY c.slug`);
    expect(rows.map((r) => r.slug)).toEqual([]);
  });

  it('sert la fiche traduite en anglais, la fiche française sinon ; commande, code et risques inchangés', async () => {
    const get = (lang: string) => request(app.getHttpServer()).get('/api/v1/kb/commands/docker-ps').set('Accept-Language', lang).expect(200);
    const fr = (await get('fr')).body;
    const en = (await get('en-GB,en;q=0.9')).body;

    expect(fr).toMatchObject({ contentLocale: 'fr', translation: null });
    expect(fr.summary).toMatch(/^Liste les conteneurs/);
    expect(en).toMatchObject({ contentLocale: 'en', translation: { locale: 'en', reviewed: false, outdated: false } });
    expect(en.summary).toMatch(/^Lists containers/);
    expect(en.name).toBe(fr.name);
    expect(en.riskLevel).toBe(fr.riskLevel);
    expect(en.examples.map((e: { code: string }) => e.code)).toEqual(fr.examples.map((e: { code: string }) => e.code));
    expect(en.parameters.map((p: { flag: string }) => p.flag)).toEqual(fr.parameters.map((p: { flag: string }) => p.flag));
    expect(en.commonErrors.map((e: { error: string }) => e.error)).toEqual(fr.commonErrors.map((e: { error: string }) => e.error));
    expect(en.risks.map((r: { level: string }) => r.level)).toEqual(fr.risks.map((r: { level: string }) => r.level));
  });

  it('cherche aussi dans la traduction, et renvoie le résumé dans la langue demandée', async () => {
    const search = (q: string, lang: string) =>
      request(app.getHttpServer()).get('/api/v1/kb/commands').query({ q, platform: 'docker' }).set('Accept-Language', lang).expect(200);
    const en = (await search('memory usage', 'en')).body as { slug: string; summary: string; contentLocale: string }[];
    expect(en.map((c) => c.slug)).toContain('docker-stats');
    expect(en.find((c) => c.slug === 'docker-stats')).toMatchObject({ contentLocale: 'en', summary: expect.stringMatching(/^Shows live CPU/) });
    // En français, la recherche anglaise n'entre pas en jeu.
    const fr = (await search('memory usage', 'fr')).body as { slug: string }[];
    expect(fr.map((c) => c.slug)).not.toContain('docker-stats');
  });
});
