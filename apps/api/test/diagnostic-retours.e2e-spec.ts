import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('Diagnostic : retours et calibration (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const http = () => request(app.getHttpServer());
  const owner = newIdentity();
  let token: string;
  let sessionId: string;
  let causes: string[];

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    token = await tokenFor(owner);
    const res = await http()
      .post('/api/v1/diagnostic/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ platform: 'windows', description: 'Le PC redémarre seul pendant un jeu, le ventilateur souffle fort', useAi: false })
      .expect(201);
    sessionId = res.body.sessionId;
    causes = res.body.hypotheses.map((h: { cause: string }) => h.cause);
    expect(causes.length).toBeGreaterThan(1);
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
  });

  const feedback = (body: object, t: string | null = token, id = sessionId) => {
    const req = http().post(`/api/v1/diagnostic/sessions/${id}/feedback`);
    return (t ? req.set('Authorization', `Bearer ${t}`) : req).send(body);
  };

  it('réservé au propriétaire connecté : 401 anonyme, 404 pour un autre compte', async () => {
    await feedback({ resolved: true }, null).expect(401);
    await feedback({ resolved: true }, await tokenFor()).expect(404);
    await feedback({ resolved: true }, token, '00000000-0000-4000-8000-000000000000').expect(404);
    await feedback({ resolved: true }, token, 'pas-un-uuid').expect(400);
  });

  it('refuse une piste désignée sans résolution, ou qui n’avait pas été proposée', async () => {
    await feedback({ resolved: false, causeCode: causes[0] }).expect(400);
    await feedback({ resolved: true, causeCode: 'docker_oom' }).expect(400);
  });

  it('enregistre le retour, puis le remplace si la personne se ravise', async () => {
    const res = await feedback({ resolved: true, causeCode: causes[1] }).expect(201);
    expect(res.body).toMatchObject({ sessionId, resolved: true, causeCode: causes[1] });
    let row = (await pool.query('SELECT resolved, resolved_cause_code, feedback_at FROM diagnostic.sessions WHERE id = $1', [sessionId])).rows[0];
    expect(row).toMatchObject({ resolved: true, resolved_cause_code: causes[1] });
    expect(row.feedback_at).not.toBeNull();

    await feedback({ resolved: false }).expect(201);
    row = (await pool.query('SELECT resolved, resolved_cause_code FROM diagnostic.sessions WHERE id = $1', [sessionId])).rows[0];
    expect(row).toEqual({ resolved: false, resolved_cause_code: null });
  });

  it('mes diagnostics : le retour y figure, et rien des autres comptes', async () => {
    const res = await http().get('/api/v1/diagnostic/sessions').set('Authorization', `Bearer ${token}`).expect(200);
    const mine = res.body.find((d: { id: string }) => d.id === sessionId);
    expect(mine).toMatchObject({ platform: 'windows', feedbackOpen: true, feedback: { resolved: false, causeCode: null } });
    expect(mine.hypotheses.length).toBeLessThanOrEqual(3);
    expect(mine.hypotheses[0]).toEqual({ cause: causes[0], label: expect.any(String) });
    const other = await http().get('/api/v1/diagnostic/sessions').set('Authorization', `Bearer ${await tokenFor()}`).expect(200);
    expect(other.body).toEqual([]);
    await http().get('/api/v1/diagnostic/sessions').expect(401);
  });

  it('figure dans l’export RGPD de la personne', async () => {
    const res = await http().get('/api/v1/me/privacy/export').set('Authorization', `Bearer ${token}`).expect(200);
    const mine = res.body.data.diagnostics.find((d: { id: string }) => d.id === sessionId);
    expect(mine).toMatchObject({ resolved: false, resolved_cause_code: null });
    expect(mine.feedback_at).toBeTruthy();
  });

  it('plus de retour après 30 jours', async () => {
    await pool.query(`UPDATE diagnostic.sessions SET created_at = now() - interval '31 days' WHERE id = $1`, [sessionId]);
    await feedback({ resolved: true, causeCode: causes[0] }).expect(409);
    await pool.query(`UPDATE diagnostic.sessions SET created_at = now() WHERE id = $1`, [sessionId]);
  });

  it('rapport de calibration : relecteurs seulement, chiffres sans donnée personnelle', async () => {
    await feedback({ resolved: true, causeCode: causes[1] }).expect(201);
    await http().get('/api/v1/diagnostic/calibration').set('Authorization', `Bearer ${token}`).expect(403);
    const reviewer = await tokenFor(newIdentity(), ['reviewer']);
    await http().get('/api/v1/diagnostic/calibration?platform=amiga').set('Authorization', `Bearer ${reviewer}`).expect(400);
    await http().get('/api/v1/diagnostic/calibration?days=3').set('Authorization', `Bearer ${reviewer}`).expect(400);

    const res = await http().get('/api/v1/diagnostic/calibration?platform=windows&days=30').set('Authorization', `Bearer ${reviewer}`).expect(200);
    expect(res.body).toMatchObject({ platform: 'windows', days: 30, minSample: 5 });
    expect(res.body.feedbackCount).toBeGreaterThanOrEqual(1);
    const cause = res.body.causes.find((c: { code: string }) => c.code === causes[1]);
    expect(cause.confirmed).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(res.body)).not.toContain(sessionId);
    expect(JSON.stringify(res.body)).not.toContain('ventilateur souffle');
  });
});
