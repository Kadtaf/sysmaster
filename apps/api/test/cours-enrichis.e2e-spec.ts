import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client, Pool } from 'pg';
import request from 'supertest';
import { NOT_PRACTICE_ONLY } from '../src/modules/assessment/infrastructure/bank.sql';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const COURSES = ['linux-ligne-de-commande', 'linux-systemd', 'linux-reseau', 'linux-stockage'];
const PATH = 'administrateur-linux';

/** Le seed 024 propose une nouvelle version de cours déjà en ligne ; seule une personne la publie. */
describeDb('Cours enrichis : dépôt et relecture (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const seed = readFileSync(join(__dirname, '../../../db/seeds/024_cours_enrichis.sql'), 'utf8');
  const http = () => request(app.getHttpServer());
  let reviewer: (r: request.Test) => request.Test;

  type Rev = { id: string; kind: string; status: string; slug: string; is_new: boolean };
  const ids = [...seed.matchAll(/seed_revision\('([0-9a-f-]{36})'/g)].map((m) => m[1]);
  const revisions = async () =>
    (await pool.query<Rev>(`SELECT id, kind, status::text AS status, content->>'slug' AS slug, is_new FROM editorial.revisions WHERE id = ANY($1)`, [ids])).rows;
  /** Joue le seed sur une connexion à part, et rend les avertissements. */
  async function load(): Promise<string[]> {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    const warnings: string[] = [];
    client.on('notice', (n) => { if (n.severity === 'WARNING') warnings.push(n.message ?? ''); });
    await client.connect();
    try {
      await client.query(seed);
    } finally {
      await client.end();
    }
    return warnings;
  }
  const review = (id: string, body: object) => reviewer(http().post(`/api/v1/editorial/revisions/${id}/review`).send(body));

  // Le texte d'origine est remis en place à la fin : d'autres suites s'appuient dessus.
  const online = async () => (await pool.query<{ id: string; slug: string; content_md: string; title: string; objectives: string[]; est_minutes: number; type: string }>(
    `SELECT l.id, l.slug, l.content_md, l.title, l.objectives, l.est_minutes, l.type FROM learning.lessons l JOIN learning.modules m ON m.id = l.module_id
       JOIN learning.courses c ON c.id = m.course_id WHERE c.slug = ANY($1) ORDER BY l.id`, [COURSES])).rows;
  let lessons: Awaited<ReturnType<typeof online>> = [];
  let courses: { id: string; title: string; summary: string }[] = [];
  let path: { id: string; title: string; summary: string; est_hours: number };

  async function restore() {
    await pool.query(`DELETE FROM editorial.revisions WHERE id = ANY($1)`, [ids]);
    for (const l of lessons) {
      await pool.query(`UPDATE learning.lessons SET content_md = $2, title = $3, objectives = $4, est_minutes = $5, type = $6 WHERE id = $1`, [l.id, l.content_md, l.title, l.objectives, l.est_minutes, l.type]);
    }
    for (const c of courses) await pool.query(`UPDATE learning.courses SET title = $2, summary = $3 WHERE id = $1`, [c.id, c.title, c.summary]);
    await pool.query(`UPDATE learning.learning_paths SET title = $2, summary = $3, est_hours = $4 WHERE id = $1`, [path.id, path.title, path.summary, path.est_hours]);
    await pool.query(`DELETE FROM assessment.questions WHERE id IN (SELECT q.question_id FROM assessment.quiz_questions q JOIN assessment.quizzes z ON z.id = q.quiz_id WHERE z.slug LIKE 'entrainement-linux-%')`);
    await pool.query(`DELETE FROM assessment.quizzes WHERE slug LIKE 'entrainement-linux-%'`);
  }

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp());
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    lessons = await online();
    courses = (await pool.query(`SELECT id, title, summary FROM learning.courses WHERE slug = ANY($1)`, [COURSES])).rows;
    path = (await pool.query(`SELECT id, title, summary, est_hours FROM learning.learning_paths WHERE slug = $1`, [PATH])).rows[0];
    const token = await tokenFor(newIdentity(), ['reviewer']);
    reviewer = (r) => r.auth(token, { type: 'bearer' });
  });
  afterAll(async () => {
    if (path) {
      await restore();
      await load();
    }
    await pool?.end();
    await app?.close();
  });

  it('dépose neuf révisions en relecture, sans changer le texte en ligne', async () => {
    const rows = await revisions();
    expect(rows.map((r) => `${r.kind} ${r.status} ${r.is_new}`).sort()).toEqual([
      ...Array(4).fill('course in_review false'), 'path in_review false', ...Array(4).fill('quiz in_review true'),
    ]);
    const lesson = (await http().get('/api/v1/learning/courses/linux-stockage/lessons/disque-plein-methode').expect(200)).body;
    expect(lesson.contentMd).not.toContain('## Atelier');
    await http().get('/api/v1/quizzes/entrainement-linux-stockage').expect(404);
    expect(await load()).toEqual([]);
    expect(await revisions()).toHaveLength(9);
  });

  it('ne propose rien si le cours a changé en ligne ou si une autre révision est ouverte, et le signale', async () => {
    await pool.query(`DELETE FROM editorial.revisions WHERE id = ANY($1)`, [ids]);
    await pool.query(`UPDATE learning.lessons SET content_md = content_md || ' Précision ajoutée en ligne.' WHERE id = $1`, [lessons.find((l) => l.slug === 'dns-ou-reseau')!.id]);
    const author = (await pool.query<{ id: string }>(`SELECT id FROM iam.users WHERE status = 'active' LIMIT 1`)).rows[0].id;
    const other = (await pool.query<{ id: string }>(
      `INSERT INTO editorial.revisions (kind, course_id, is_new, content, author_id) SELECT 'course', id, false, jsonb_build_object('slug', slug), $1 FROM learning.courses WHERE slug = 'linux-stockage' RETURNING id`, [author],
    )).rows[0].id;
    try {
      const warnings = await load();
      expect(warnings).toHaveLength(2);
      expect(warnings.join('\n')).toMatch(/linux-reseau.*modifié en ligne[\s\S]*linux-stockage.*autre révision/);
      expect((await revisions()).filter((r) => r.kind === 'course').map((r) => r.slug).sort()).toEqual(['linux-ligne-de-commande', 'linux-systemd']);
    } finally {
      await pool.query(`DELETE FROM editorial.revisions WHERE id = $1`, [other]);
      await restore();
    }
    expect(await load()).toEqual([]);
    expect(await revisions()).toHaveLength(9);
  });

  it('l’approbation remplace le texte et garde l’identité des leçons, donc la progression', async () => {
    const learner = newIdentity();
    const token = await tokenFor(learner, ['learner']);
    const lesson = lessons.find((l) => l.slug === 'disque-plein-methode')!;
    await http().get('/api/v1/me').auth(token, { type: 'bearer' });
    const userId = (await pool.query<{ id: string }>(`SELECT id FROM iam.users ORDER BY created_at DESC LIMIT 1`)).rows[0].id;
    await pool.query(`INSERT INTO learning.lesson_progress (user_id, lesson_id, status) VALUES ($1, $2, 'completed') ON CONFLICT DO NOTHING`, [userId, lesson.id]);

    const rows = await revisions();
    for (const kind of ['quiz', 'course', 'path']) {
      for (const r of rows.filter((x) => x.kind === kind)) {
        const res = await review(r.id, { decision: 'approve' });
        expect({ slug: r.slug, status: res.status, body: res.status === 200 ? '' : res.body }).toEqual({ slug: r.slug, status: 200, body: '' });
      }
    }
    expect((await online()).map((l) => `${l.id} ${l.slug}`)).toEqual(lessons.map((l) => `${l.id} ${l.slug}`));
    expect((await pool.query(`SELECT 1 FROM learning.lesson_progress WHERE user_id = $1 AND lesson_id = $2`, [userId, lesson.id])).rowCount).toBe(1);
    expect((await http().get('/api/v1/learning/courses/linux-stockage/lessons/disque-plein-methode').expect(200)).body.contentMd).toContain('## Atelier');
    expect((await http().get(`/api/v1/learning/paths/${PATH}`).expect(200)).body.estHours).toBeLessThan(20);

    // Les Anglophones gardent l'ancienne traduction, signalée comme à reprendre.
    const en = (await http().get('/api/v1/learning/courses/linux-stockage').set('Accept-Language', 'en').expect(200)).body;
    expect(en).toMatchObject({ contentLocale: 'en', translation: { outdated: true } });

    const bank = (await pool.query(`SELECT count(*)::int AS n FROM assessment.questions x JOIN assessment.quiz_questions qq ON qq.question_id = x.id
                                      JOIN assessment.quizzes z ON z.id = qq.quiz_id WHERE z.slug LIKE 'entrainement-linux-%' AND ${NOT_PRACTICE_ONLY}`)).rows[0].n;
    expect(bank).toBe(0);

    // Publié : recharger le seed ne propose plus rien.
    expect(await load()).toEqual([]);
    expect(new Set((await revisions()).map((r) => r.status))).toEqual(new Set(['published']));
    await pool.query(`DELETE FROM learning.lesson_progress WHERE user_id = $1`, [userId]);
  });
});
