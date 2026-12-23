import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import type { CauseTranslationContent } from '../src/modules/diagnostic/domain/translation';

/**
 * Connaissances du diagnostic traduites (seed 021) : chaque traduction suit sa cause française
 * (mêmes étapes, mêmes règles, mêmes indices), et l'API sert les textes anglais selon
 * Accept-Language, avec les mêmes probabilités. Une traduction périmée n'est pas servie.
 */
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

const FRENCH = /\b(les|des|une|est|pour|avec|dans|qui|sur|pas|aucun|redémarre)\b/i;

interface CauseRow {
  code: string;
  content: CauseTranslationContent;
  fresh: boolean;
  steps: number;
  rules: string[];
  evidence: string[];
}

describeDb('Diagnostic en anglais (e2e, PostgreSQL)', () => {
  let app: INestApplication;
  let pool: Pool;
  const analyze = (lang: string, body: object) =>
    request(app.getHttpServer()).post('/api/v1/diagnostic/analyze').set('Accept-Language', lang).send(body).expect(201);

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

  it('chaque cause et chaque symptôme ont une traduction à jour qui suit la version française', async () => {
    const missing = await pool.query<{ code: string }>(`
      SELECT code FROM diagnostic.causes c
       WHERE NOT EXISTS (SELECT 1 FROM diagnostic.cause_translations t WHERE t.cause_code = c.code AND t.locale = 'en')
      UNION ALL
      SELECT code FROM diagnostic.symptoms s
       WHERE NOT EXISTS (SELECT 1 FROM diagnostic.symptom_translations t WHERE t.symptom_code = s.code AND t.locale = 'en')`);
    expect(missing.rows.map((r) => r.code)).toEqual([]);

    const { rows } = await pool.query<CauseRow>(`
      SELECT c.code, t.content, t.source_fingerprint = diagnostic.cause_fingerprint(c.code) AS fresh,
             jsonb_array_length(c.action_plan) AS steps,
             coalesce((SELECT array_agg(symptom_code ORDER BY symptom_code) FROM diagnostic.rules r WHERE r.cause_code = c.code), '{}') AS rules,
             coalesce((SELECT array_agg(name ORDER BY name) FROM diagnostic.evidence_patterns p WHERE p.cause_code = c.code), '{}') AS evidence
        FROM diagnostic.causes c JOIN diagnostic.cause_translations t ON t.cause_code = c.code AND t.locale = 'en'`);
    const issues: string[] = [];
    for (const r of rows) {
      const t = r.content;
      if (!r.fresh) issues.push(`${r.code} : traduction plus ancienne que la cause française`);
      if (t.actionPlan.length !== r.steps) issues.push(`${r.code} : ${t.actionPlan.length} étapes au lieu de ${r.steps}`);
      if (Object.keys(t.rules).sort().join() !== r.rules.join()) issues.push(`${r.code} : règles différentes`);
      if (Object.keys(t.evidence).sort().join() !== r.evidence.join()) issues.push(`${r.code} : indices différents`);
      const texts = [t.label, t.explanation, ...t.actionPlan.flatMap((s) => [s.step, s.why]), ...Object.values(t.rules), ...Object.values(t.evidence)];
      const french = texts.filter((s) => FRENCH.test(s));
      if (french.length) issues.push(`${r.code} : resté en français : ${french[0]}`);
    }
    const symptoms = await pool.query<{ code: string; label: string; fresh: boolean }>(`
      SELECT s.code, t.label, t.source_fingerprint = diagnostic.symptom_fingerprint(s.code) AS fresh
        FROM diagnostic.symptoms s JOIN diagnostic.symptom_translations t ON t.symptom_code = s.code AND t.locale = 'en'`);
    for (const s of symptoms.rows) {
      if (!s.fresh) issues.push(`${s.code} : traduction plus ancienne que le symptôme français`);
      if (FRENCH.test(s.label)) issues.push(`${s.code} : libellé resté en français`);
    }
    expect(issues).toEqual([]);
  });

  it('liste les symptômes en anglais', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/diagnostic/symptoms?platform=windows').set('Accept-Language', 'en').expect(200);
    expect(res.body).toContainEqual({ code: 'unexpected_reboot', label: 'The PC restarts on its own', platform: 'windows' });
  });

  it('comprend une description anglaise et répond en anglais, avec les mêmes probabilités qu’en français', async () => {
    const en = await analyze('en', { platform: 'windows', description: 'My PC restarts on its own while gaming and gets very hot' });
    const fr = await analyze('fr', { platform: 'windows', symptoms: en.body.detectedSymptoms.map((s: { code: string }) => s.code) });
    expect(en.body.detectedSymptoms.map((s: { code: string }) => s.code).sort()).toEqual(['loud_fans', 'reboot_under_load', 'unexpected_reboot']);
    expect(en.body.hypotheses[0]).toMatchObject({ cause: 'overheating', label: 'Overheating' });
    expect(en.body.hypotheses[0].actionPlan[0]).toEqual({ step: 'Measure temperatures under load (HWiNFO)', why: 'Confirm before taking anything apart', risk: 'none' });
    expect(en.body.hypotheses[0].reasoning[0]).toMatch(/^“.+” is common with this cause \(\d+%\): /);
    expect(en.body.hypotheses.map((h: { cause: string; probability: number }) => [h.cause, h.probability])).toEqual(
      fr.body.hypotheses.map((h: { cause: string; probability: number }) => [h.cause, h.probability]),
    );
    expect(fr.body.hypotheses[0].label).toBe('Surchauffe');
    for (const q of en.body.clarifyingQuestions) expect(q.question).toMatch(/^Do you see this: “.+”\?$/);
  });

  it('nomme en anglais l’indice trouvé dans le journal', async () => {
    const res = await analyze('en', { platform: 'linux', description: 'PostgreSQL stopped', evidence: 'could not write to file "pg_wal/xlogtemp.1": No space left on device' });
    expect(res.body.hypotheses[0]).toMatchObject({ cause: 'linux_disk_full', label: 'Full partition' });
    const sel = await analyze('en', { platform: 'linux', evidence: 'nginx: [emerg] unknown directive "servr_name" in /etc/nginx/sites-enabled/site:3' });
    expect(sel.body.matchedEvidence).toContainEqual({ name: 'Configuration syntax error', cause: 'Error in a configuration file' });
  });

  it('sert la version française quand la cause a changé depuis sa traduction', async () => {
    const { rows } = await pool.query<{ explanation: string }>(`SELECT explanation FROM diagnostic.causes WHERE code = 'docker_oom'`);
    const original = rows[0].explanation;
    try {
      await pool.query(`UPDATE diagnostic.causes SET explanation = $1 WHERE code = 'docker_oom'`, [`${original} Précision ajoutée.`]);
      const res = await analyze('en', { platform: 'docker', symptoms: ['docker_restart_loop', 'docker_slow_memory'], evidence: 'OOMKilled true' });
      const oom = res.body.hypotheses.find((h: { cause: string }) => h.cause === 'docker_oom');
      expect(oom).toMatchObject({ label: 'Conteneur tué pour dépassement de mémoire' });
      expect(oom.explanation).toContain('Précision ajoutée.');
    } finally {
      await pool.query(`UPDATE diagnostic.causes SET explanation = $1 WHERE code = 'docker_oom'`, [original]);
    }
  });

  it('l’outil de l’assistant reconnaît une question anglaise', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai/deduction')
      .set('x-ai-token', process.env.AI_SERVICE_TOKEN ?? 'dev-only-ai-token')
      .send({ platform: 'windows', text: 'My PC restarts on its own while gaming', language: 'en' })
      .expect(200);
    expect(res.body.symptoms).toEqual(expect.arrayContaining(['The PC restarts on its own']));
    expect(res.body.hypotheses[0].label).toMatch(/^[A-Z][a-z]/);
    expect(JSON.stringify(res.body.hypotheses)).not.toMatch(/« /);
  });
});
