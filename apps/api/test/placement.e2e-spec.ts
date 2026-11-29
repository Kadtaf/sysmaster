import { INestApplication } from '@nestjs/common';
import type { PlacementResultDto, PlacementSessionDto, PlacementTopicDto } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('Test de positionnement (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const users: string[] = [];
  const http = () => request(app.getHttpServer());

  async function member() {
    const identity = newIdentity();
    const token = await tokenFor(identity, ['learner']);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    const id = (await as(http().get('/api/v1/me')).expect(200)).body.id as string;
    users.push(id);
    return { id, as };
  }
  /** Bonnes réponses, lues en base : le test ne les renvoie jamais. */
  async function key(ids: string[]) {
    const { rows } = await pool.query(
      `SELECT id, difficulty, CASE jsonb_typeof(answer) WHEN 'array' THEN answer ELSE jsonb_build_array(answer) END AS answer
         FROM assessment.questions WHERE id = ANY($1::uuid[])`, [ids]);
    return new Map(rows.map((r) => [r.id as string, { difficulty: r.difficulty as string, answer: r.answer as string[] }]));
  }

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM assessment.placement_tests WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool?.end();
    await app?.close();
  });

  it('domaines publics, test sans corrigé, niveau estimé et recommandations', async () => {
    const topics = (await http().get('/api/v1/placement/topics').expect(200)).body as PlacementTopicDto[];
    expect(topics.map((t) => t.platform)).toContain('linux');

    const me = await member();
    await http().post('/api/v1/placement').send({ platform: 'linux' }).expect(401);
    const test = (await me.as(http().post('/api/v1/placement').send({ platform: 'linux' })).expect(201)).body as PlacementSessionDto;
    expect(test.questions.length).toBeGreaterThanOrEqual(6);
    expect(JSON.stringify(test)).not.toMatch(/"answer"|explanation/);

    // Juste aux deux premiers niveaux, rien au-delà : niveau intermédiaire acquis, on vise « avancé ».
    const k = await key(test.questions.map((q) => q.id));
    const answers = Object.fromEntries(test.questions
      .filter((q) => ['beginner', 'intermediate'].includes(k.get(q.id)!.difficulty))
      .map((q) => [q.id, k.get(q.id)!.answer]));
    const result = (await me.as(http().post(`/api/v1/placement/${test.id}/submit`).send({ answers })).expect(200)).body as PlacementResultDto;
    expect(result).toMatchObject({ platform: 'linux', level: 'intermediate', target: 'advanced' });
    expect(result.byLevel.find((l) => l.level === 'beginner')).toMatchObject({ correct: 3, total: 3 });
    expect(result.paths.length).toBeGreaterThan(0);
    expect(result.courses.filter((c) => c.mastered).every((c) => c.difficulty === 'beginner' || c.difficulty === 'intermediate')).toBe(true);

    // Un test ne se rend qu'une fois.
    await me.as(http().post(`/api/v1/placement/${test.id}/submit`).send({ answers })).expect(409);

    const mine = (await me.as(http().get('/api/v1/placement/mine')).expect(200)).body as PlacementResultDto[];
    expect(mine).toEqual([expect.objectContaining({ id: test.id, level: 'intermediate' })]);

    // Sans inscription, le tableau de bord propose le parcours conseillé par le test.
    const dash = (await me.as(http().get('/api/v1/me/dashboard')).expect(200)).body;
    expect(dash.recommendations).toEqual([expect.objectContaining({ kind: 'start', href: `/parcours/${result.paths[0]!.slug}` })]);

    // RGPD : le test figure dans l'export.
    const exported = (await me.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(exported.testsPositionnement).toEqual([expect.objectContaining({ platform: 'linux', level: 'intermediate' })]);
  });

  it('aucune réponse : on part du début', async () => {
    const me = await member();
    const test = (await me.as(http().post('/api/v1/placement').send({ platform: 'linux' })).expect(201)).body as PlacementSessionDto;
    const result = (await me.as(http().post(`/api/v1/placement/${test.id}/submit`).send({ answers: {} })).expect(200)).body as PlacementResultDto;
    expect(result).toMatchObject({ level: null, target: 'beginner' });
  });

  it("le test d'un autre est introuvable ; un test expiré est à recommencer ; domaine sans questions refusé", async () => {
    const a = await member();
    const b = await member();
    const test = (await a.as(http().post('/api/v1/placement').send({ platform: 'linux' })).expect(201)).body as PlacementSessionDto;
    await b.as(http().post(`/api/v1/placement/${test.id}/submit`).send({ answers: {} })).expect(404);

    await pool.query(`UPDATE assessment.placement_tests SET expires_at = now() - interval '5 minutes' WHERE id = $1`, [test.id]);
    await a.as(http().post(`/api/v1/placement/${test.id}/submit`).send({ answers: {} })).expect(410);

    await a.as(http().post('/api/v1/placement').send({ platform: 'ipados' })).expect(400);
    await a.as(http().post('/api/v1/placement').send({ platform: 'amiga' })).expect(400);
  });

  it('un nouveau test remplace celui qui n’a pas été rendu', async () => {
    const me = await member();
    const first = (await me.as(http().post('/api/v1/placement').send({ platform: 'linux' })).expect(201)).body as PlacementSessionDto;
    await me.as(http().post('/api/v1/placement').send({ platform: 'network' })).expect(201);
    await me.as(http().post(`/api/v1/placement/${first.id}/submit`).send({ answers: {} })).expect(404);
    const { rows } = await pool.query(`SELECT platform FROM assessment.placement_tests WHERE user_id = $1`, [me.id]);
    expect(rows).toEqual([{ platform: 'network' }]);
  });
});
