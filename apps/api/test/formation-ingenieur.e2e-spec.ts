import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import request from 'supertest';
import { NOT_PRACTICE_ONLY } from '../src/modules/assessment/infrastructure/bank.sql';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const PATH = 'ingenieur-systemes-infrastructures';

/** Le seed 023 dépose la formation en relecture ; seule une personne la publie (docs/10 §8). */
describeDb('Formation Ingénieur : dépôt et relecture (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const seed = readFileSync(join(__dirname, '../../../db/seeds/023_formation_ingenieur.sql'), 'utf8');
  // Le compte technique signe aussi les cours enrichis (seed 024) : ce test ne regarde que ses révisions.
  const ids = [...seed.matchAll(/seed_draft\('([0-9a-f-]{36})'/g)].map((m) => m[1]);
  const http = () => request(app.getHttpServer());
  let reviewer: (r: request.Test) => request.Test;
  let initial: { kind: string; slug: string }[] = [];

  const revisions = async () =>
    (await pool.query(`SELECT id, kind, status::text AS status, content->>'slug' AS slug FROM editorial.revisions WHERE id = ANY($1)`, [ids])).rows as
      { id: string; kind: string; status: string; slug: string }[];
  /** Retire ce que ce test a publié, puis dépose de nouveau les brouillons. */
  async function reset() {
    const slugs = (kind: string) => initial.filter((r) => r.kind === kind).map((r) => r.slug);
    await pool.query(`DELETE FROM editorial.revisions WHERE id = ANY($1)`, [ids]);
    await pool.query(`DELETE FROM learning.learning_paths WHERE slug = ANY($1)`, [slugs('path')]);
    await pool.query(`DELETE FROM learning.courses WHERE slug = ANY($1)`, [slugs('course')]);
    await pool.query(`DELETE FROM assessment.questions WHERE id IN (SELECT q.question_id FROM assessment.quiz_questions q JOIN assessment.quizzes z ON z.id = q.quiz_id WHERE z.slug = ANY($1))`, [slugs('quiz')]);
    await pool.query(`DELETE FROM assessment.quizzes WHERE slug = ANY($1)`, [slugs('quiz')]);
    await pool.query(`DELETE FROM labs.lab_templates WHERE slug = ANY($1)`, [slugs('lab')]);
    await pool.query(seed);
  }

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp());
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    initial = await revisions();
    const token = await tokenFor(newIdentity(), ['reviewer']);
    reviewer = (r) => r.auth(token, { type: 'bearer' });
  });
  afterAll(async () => {
    if (initial.length > 0) await reset();
    await pool?.end();
    await app?.close();
  });

  it('rien n’est public tant que personne n’a approuvé', async () => {
    expect(initial).toHaveLength(15);
    expect(new Set((await revisions()).map((r) => r.status))).toEqual(new Set(['in_review']));
    await http().get(`/api/v1/learning/paths/${PATH}`).expect(404);
    await http().get('/api/v1/learning/courses/ing-linux-performances').expect(404);
    await http().get('/api/v1/quizzes/ing-quiz-performances').expect(404);
    await http().get('/api/v1/labs/ing-linux-durcir-ssh').expect(404);
  });

  it('recharger le seed ne change rien ; un brouillon renvoyé revient seulement si son texte a changé', async () => {
    await pool.query(seed);
    expect(await revisions()).toHaveLength(15);
    const quiz = (await revisions()).find((r) => r.kind === 'quiz')!;
    const status = async () => (await revisions()).find((r) => r.id === quiz.id)!.status;
    await reviewer(http().post(`/api/v1/editorial/revisions/${quiz.id}/review`).send({ decision: 'request_changes', comment: 'Question 3 ambiguë, à préciser.' })).expect(200);
    await pool.query(seed);
    expect(await status()).toBe('changes_requested');
    // Le texte du dépôt diffère maintenant de celui qui a été renvoyé.
    await pool.query(`UPDATE editorial.revisions SET content = jsonb_set(content, '{title}', '"Ancien titre"') WHERE id = $1`, [quiz.id]);
    await pool.query(seed);
    expect(await status()).toBe('in_review');
  });

  it('approuvés dans l’ordre conseillé, les brouillons deviennent publics, sans questions pour les examens', async () => {
    const rows = await revisions();
    for (const kind of ['lab', 'quiz', 'course', 'path']) {
      for (const r of rows.filter((x) => x.kind === kind)) {
        const res = await reviewer(http().post(`/api/v1/editorial/revisions/${r.id}/review`).send({ decision: 'approve' }));
        expect({ slug: r.slug, status: res.status, body: res.status === 200 ? '' : res.body }).toEqual({ slug: r.slug, status: 200, body: '' });
      }
    }
    expect((await http().get(`/api/v1/learning/paths/${PATH}`).expect(200)).body.courses).toHaveLength(5);
    await http().get('/api/v1/labs/ing-linux-durcir-ssh').expect(200);
    expect((await http().get('/api/v1/quizzes/ing-quiz-performances').expect(200)).body.questions).toHaveLength(10);

    const bank = async (filter: string) =>
      (await pool.query(`SELECT count(*)::int AS n FROM assessment.questions x JOIN assessment.quiz_questions qq ON qq.question_id = x.id
                           JOIN assessment.quizzes z ON z.id = qq.quiz_id WHERE z.slug LIKE 'ing-quiz-%' AND x.reviewed ${filter}`)).rows[0].n as number;
    expect(await bank('')).toBe(50);
    expect(await bank(`AND ${NOT_PRACTICE_ONLY}`)).toBe(0);

    // Publié : le dépôt n'y touche plus, même si le texte en ligne a changé.
    await pool.query(`UPDATE learning.courses SET title = 'Titre corrigé en ligne' WHERE slug = 'ing-linux-performances'`);
    await pool.query(seed);
    expect((await http().get('/api/v1/learning/courses/ing-linux-performances').expect(200)).body.title).toBe('Titre corrigé en ligne');
    expect(new Set((await revisions()).map((r) => r.status))).toEqual(new Set(['published']));
  });
});
