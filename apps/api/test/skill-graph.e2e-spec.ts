import { INestApplication } from '@nestjs/common';
import type { CourseDetail, SkillNodeDto } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('Graphe de compétences et prérequis des cours (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  let saved: SkillNodeDto[] = [];
  const http = () => request(app.getHttpServer());

  async function as(roles: string[]) {
    const token = await tokenFor(newIdentity(), roles);
    const call = (r: request.Test) => r.auth(token, { type: 'bearer' });
    await call(http().get('/api/v1/me')).expect(200);
    return call;
  }
  const put = (call: (r: request.Test) => request.Test, code: string, requires: string[]) =>
    call(http().put(`/api/v1/learning/skills/${code}/prerequisites`).send({ requires }));

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    saved = (await http().get('/api/v1/learning/skills').expect(200)).body;
  });
  afterAll(async () => {
    // Graphe de démo remis tel qu'il était.
    const admin = await as(['admin']);
    for (const s of saved) await put(admin, s.code, s.requires).expect(200);
    await pool?.end();
    await app?.close();
  });

  it('un cours indique les cours à suivre avant, terminés ou non', async () => {
    const anonymous = (await http().get('/api/v1/learning/courses/linux-stockage').expect(200)).body as CourseDetail;
    expect(anonymous.prerequisites).toEqual([
      expect.objectContaining({ slug: 'linux-ligne-de-commande', completed: null, skills: expect.arrayContaining([{ code: 'linux.shell', name: 'Ligne de commande Linux' }]) }),
      expect.objectContaining({ slug: 'linux-systemd', completed: null }),
    ]);
    // Le premier cours d'un parcours n'a pas de prérequis.
    expect((await http().get('/api/v1/learning/courses/linux-ligne-de-commande').expect(200)).body.prerequisites).toEqual([]);

    // Après avoir validé toutes les leçons de la ligne de commande, ce prérequis est « terminé ».
    const learner = await as(['learner']);
    const basics = (await learner(http().get('/api/v1/learning/courses/linux-ligne-de-commande')).expect(200)).body as CourseDetail & { modules: { lessons: { id: string }[] }[] };
    for (const l of basics.modules.flatMap((m) => m.lessons)) await learner(http().post(`/api/v1/learning/lessons/${l.id}/complete`)).expect(200);
    const mine = (await learner(http().get('/api/v1/learning/courses/linux-stockage')).expect(200)).body as CourseDetail;
    expect(mine.prerequisites.map((p) => [p.slug, p.completed])).toEqual([['linux-ligne-de-commande', true], ['linux-systemd', false]]);
  });

  it('seuls relecteurs et administrateurs modifient le graphe, sans boucle ni code inconnu, avec audit', async () => {
    await put(await as(['learner']), 'docker.containers', []).expect(403);
    await put(await as(['author']), 'docker.containers', []).expect(403);
    await http().put('/api/v1/learning/skills/docker.containers/prerequisites').send({ requires: [] }).expect(401);

    const reviewer = await as(['reviewer']);
    await put(reviewer, 'linux.shell', ['linux.journald']).expect(409); // journald → systemd → shell
    await put(reviewer, 'docker.containers', ['linux.inconnu']).expect(400);
    await put(reviewer, 'docker.inconnu', []).expect(404);
    await put(reviewer, 'docker.containers', ['pas un code']).expect(400);

    const updated = (await put(reviewer, 'docker.containers', ['linux.network', 'linux.shell', 'linux.network']).expect(200)).body as SkillNodeDto;
    expect(updated).toMatchObject({ code: 'docker.containers', requires: ['linux.network', 'linux.shell'] });
    const docker = (await http().get('/api/v1/learning/courses/docker-essentiels').expect(200)).body as CourseDetail;
    expect(docker.prerequisites.map((p) => p.slug)).toEqual(['linux-ligne-de-commande', 'linux-reseau']);

    const { rows } = await pool.query(
      `SELECT metadata FROM platform.audit_log WHERE action = 'skills.prerequisites' AND target_id = 'docker.containers' ORDER BY created_at DESC LIMIT 1`,
    );
    expect(rows[0].metadata).toEqual({ requires: ['linux.network', 'linux.shell'] });
  });
});
