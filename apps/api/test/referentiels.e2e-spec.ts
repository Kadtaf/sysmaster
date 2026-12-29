import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('Référentiels de compétences et journal d’audit (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const users: string[] = [];
  // Certification propre au test : les vrais brouillons ne sont jamais publiés ici.
  const CODE = 'TST-' + Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 5).toUpperCase().padEnd(5, 'X');
  const LAB = 'linux-port-80-occupe';
  const http = () => request(app.getHttpServer());

  async function person(roles = ['learner']) {
    const identity = newIdentity();
    const token = await tokenFor(identity, roles);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    await as(http().get('/api/v1/me')).expect(200);
    const id = (await pool.query(`SELECT id FROM iam.users WHERE idp_subject = $1`, [identity.sub])).rows[0].id as string;
    users.push(id);
    return { id, as };
  }
  const content = (statement: string, labs = [LAB]) => ({
    domains: [{ code: 'SVC', title: { fr: 'Services', en: 'Services (en)' }, skills: [{ code: 'SVC-1', statement: { fr: statement, en: `${statement} (en)` }, exam: true, labs }] }],
  });

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    await pool.query(
      `INSERT INTO assessment.certifications (code, title, description, level, required_labs, exam_platforms, exam_question_count)
       VALUES ($1, 'Certification de test', 'Test', 'beginner', $2, '{linux}', 5)`,
      [CODE, [LAB]],
    );
    await pool.query(`INSERT INTO assessment.certification_frameworks (certification_code, version, content) VALUES ($1, 1, $2)`, [CODE, JSON.stringify(content('Brouillon', []))]);
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM assessment.certificates WHERE certification_code = $1`, [CODE]);
    await pool.query(`DELETE FROM assessment.exam_sessions WHERE certification_code = $1`, [CODE]);
    await pool.query(`DELETE FROM labs.instances WHERE user_id = ANY($1::uuid[])`, [users]);
    // Une version publiée ne se supprime pas : on lève la protection pour cette seule transaction de nettoyage.
    const c = await pool.connect();
    await c.query('BEGIN');
    await c.query('ALTER TABLE assessment.certification_frameworks DISABLE TRIGGER certification_frameworks_frozen');
    await c.query(`DELETE FROM assessment.certification_frameworks WHERE certification_code = $1`, [CODE]);
    await c.query('ALTER TABLE assessment.certification_frameworks ENABLE TRIGGER certification_frameworks_frozen');
    await c.query('COMMIT');
    c.release();
    await pool.query(`DELETE FROM assessment.certifications WHERE code = $1`, [CODE]);
    await pool.end();
    await app?.close();
  });

  it('les référentiels fournis sont des brouillons publiables, invisibles du public', async () => {
    const admin = await person(['admin']);
    const { rows } = await pool.query(
      `SELECT certification_code AS code FROM assessment.certification_frameworks
        WHERE status = 'draft' AND version = 1 AND updated_by IS NULL AND certification_code NOT LIKE 'TST-%'`,
    );
    expect(rows).toHaveLength(10);
    for (const { code } of rows) {
      const d = (await admin.as(http().get(`/api/v1/admin/certifications/${code}`)).expect(200)).body;
      expect(d.frameworks[0]).toMatchObject({ status: 'draft', problems: [], updatedBy: null });
      expect((await http().get(`/api/v1/certifications/${code}`).expect(200)).body.framework).toBeNull();
    }
  });

  it('réservé aux administrateurs', async () => {
    const u = await person();
    for (const path of ['certifications', `certifications/${CODE}`, 'certificates', 'audit-log']) {
      await http().get(`/api/v1/admin/${path}`).expect(401);
      await u.as(http().get(`/api/v1/admin/${path}`)).expect(403);
    }
    await u.as(http().post(`/api/v1/admin/certifications/${CODE}/framework-draft/publish`).send({ revision: 1, reviewed: true })).expect(403);
  });

  it('relire, publier, attester la version signée, puis publier la suivante', async () => {
    const admin = await person(['admin']);
    const base = `/api/v1/admin/certifications/${CODE}/framework-draft`;
    const pub = (body: object) => admin.as(http().post(`${base}/publish`).send(body));

    // Un lab exigé sans compétence : publication refusée. Sans relecture confirmée : refusée aussi.
    expect((await pub({ revision: 1, reviewed: true }).expect(422)).body.problems).toEqual([{ kind: 'uncovered_lab', ref: LAB }]);
    await admin.as(http().put(base).send({ revision: 1, content: { domains: [] } })).expect(400);
    const saved = (await admin.as(http().put(base).send({ revision: 1, content: content('Diagnostiquer un service') })).expect(200)).body;
    expect(saved.frameworks[0]).toMatchObject({ revision: 2, problems: [] });
    await admin.as(http().put(base).send({ revision: 1, content: content('Écrasement') })).expect(409);
    await pub({ revision: 2 }).expect(400);
    await pub({ revision: 1, reviewed: true }).expect(409);
    await pub({ revision: 2, reviewed: true }).expect(200);
    await pub({ revision: 2, reviewed: true }).expect(409);

    const shown = (await http().get(`/api/v1/certifications/${CODE}`).set('Accept-Language', 'en').expect(200)).body.framework;
    expect(shown).toMatchObject({ label: `${CODE}@1`, domains: [{ title: 'Services (en)', skills: [{ statement: 'Diagnostiquer un service (en)', exam: true }] }] });
    expect(shown.domains[0].skills[0].labs[0]).not.toBe(LAB);

    // Une version publiée est figée en base.
    await expect(pool.query(`UPDATE assessment.certification_frameworks SET content = '{"domains":[]}' WHERE label = $1`, [`${CODE}@1`])).rejects.toThrow(/ne change plus/);
    await expect(pool.query(`DELETE FROM assessment.certification_frameworks WHERE label = $1`, [`${CODE}@1`])).rejects.toThrow(/ne se supprime pas/);

    // Examen ouvert sous la v1, v2 publiée pendant l'épreuve : le certificat atteste la v1.
    const u = await person();
    await pool.query(
      `INSERT INTO labs.instances (template_id, user_id, status, score, expires_at, ended_at) SELECT id, $1, 'solved', 100, now(), now() FROM labs.lab_templates WHERE slug = $2`,
      [u.id, LAB],
    );
    const exam = (await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(201)).body;
    await admin.as(http().post(base)).expect(201);
    await admin.as(http().post(base)).expect(409);
    await admin.as(http().put(base).send({ revision: 1, content: content('Version suivante') })).expect(200);
    const v2 = (await pub({ revision: 2, reviewed: true }).expect(200)).body;
    expect(v2.frameworks.map((f: { version: number; status: string }) => [f.version, f.status])).toEqual([[2, 'published'], [1, 'retired']]);

    const key = await pool.query(`SELECT id, answer FROM assessment.questions WHERE id = ANY($1::uuid[])`, [exam.questions.map((x: { id: string }) => x.id)]);
    const answers = Object.fromEntries(key.rows.map((r) => [r.id, Array.isArray(r.answer) ? r.answer : [r.answer]]));
    const { serial } = (await u.as(http().post(`/api/v1/exam-sessions/${exam.id}/submit`).send({ answers })).expect(200)).body.certificate;
    const cert = (await http().get(`/api/v1/certificates/${serial}`).expect(200)).body;
    expect(cert).toMatchObject({ signatureValid: true, framework: { label: `${CODE}@1`, domains: [{ skills: [{ statement: 'Diagnostiquer un service' }] }] } });

    // La version fait partie du contenu signé.
    await pool.query(`UPDATE assessment.certificates SET framework_version = $2 WHERE serial = $1`, [serial, `${CODE}@2`]);
    expect((await http().get(`/api/v1/certificates/${serial}`).expect(200)).body.signatureValid).toBe(false);

    const found = (await admin.as(http().get(`/api/v1/admin/certificates?q=${serial.toLowerCase()}`)).expect(200)).body;
    expect(found).toMatchObject({ items: [{ serial, status: 'valid', certification: { code: CODE } }], page: 1, hasMore: false });
    expect((await admin.as(http().get('/api/v1/admin/certificates?q=%25')).expect(200)).body.items).toEqual([]);

    // Journal : chaque étape, avec son auteur, la plus récente d'abord.
    const log = (await admin.as(http().get(`/api/v1/admin/audit-log?area=assessment&target=${CODE}@1`)).expect(200)).body;
    expect(log.items.map((e: { action: string }) => e.action)).toEqual(['assessment.framework_published', 'assessment.framework_draft_saved']);
    expect(log.items[0]).toMatchObject({ actor: { id: admin.id }, metadata: { replaces: null, revision: 2 } });
    expect(log.areas).toContain('assessment');
    const last = (await admin.as(http().get(`/api/v1/admin/audit-log?target=${CODE}@1&before=${log.items[0].id}`)).expect(200)).body;
    expect(last.items).toHaveLength(1);
    await admin.as(http().get('/api/v1/admin/audit-log?before=1%20OR%201')).expect(400);
  }, 30_000);
});
