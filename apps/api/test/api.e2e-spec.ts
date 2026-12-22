import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';

/**
 * Tests de bout en bout contre une vraie base PostgreSQL migrée et alimentée (pnpm db:reset).
 * Ignorés si DATABASE_URL n'est pas défini (ex. poste sans Docker). La CI les exécute toujours.
 */
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('API (e2e, PostgreSQL)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });
  afterAll(() => app?.close());

  it('GET /health', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('les messages d’erreur suivent Accept-Language, le français par défaut', async () => {
    const get = (lang?: string) => {
      const req = request(app.getHttpServer()).get('/api/v1/learning/courses/cours-inexistant');
      return (lang ? req.set('Accept-Language', lang) : req).expect(404);
    };
    expect((await get()).body).toMatchObject({ statusCode: 404, message: 'Cours « cours-inexistant » introuvable' });
    expect((await get('fr-FR,fr;q=0.9,en;q=0.8')).body.message).toBe('Cours « cours-inexistant » introuvable');
    const en = await get('en-GB,en;q=0.9');
    expect(en.body).toMatchObject({ statusCode: 404, message: 'Course “cours-inexistant” not found' });
    expect(en.headers.vary).toMatch(/Accept-Language/i);
    // Les erreurs de validation gardent leur forme : seuls les messages changent.
    const invalid = await request(app.getHttpServer()).post('/api/v1/diagnostic/analyze').set('Accept-Language', 'en').send({ platform: 'windows' }).expect(400);
    expect(invalid.body.statusCode).toBe(400);
    expect(JSON.stringify(invalid.body.message)).not.toMatch(/[éèà]/);
  });

  it('GET /learning/paths', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/learning/paths').expect(200);
    expect(res.body.map((p: { slug: string }) => p.slug)).toContain('administrateur-linux');
  });

  it('GET /kb/commands?q=journal trouve journalctl', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/kb/commands').query({ q: 'journalctl' }).expect(200);
    expect(res.body[0].slug).toBe('linux-journalctl');
  });

  it('la recherche ignore les accents : « journaux evenements » trouve Get-WinEvent', async () => {
    const search = async (q: string) =>
      (await request(app.getHttpServer()).get('/api/v1/kb/commands').query({ q }).expect(200)).body.map((c: { slug: string }) => c.slug);
    const sans = await search('journaux evenements');
    expect(sans).toContain('windows-get-winevent');
    expect(sans).toEqual(await search('journaux événements'));
  });

  it('la liste rend 50 fiches par défaut, 100 au plus avec limit', async () => {
    const list = async (query: Record<string, string>) =>
      (await request(app.getHttpServer()).get('/api/v1/kb/commands').query(query).expect(200)).body.length;
    expect(await list({})).toBe(50);
    expect(await list({ limit: '5' })).toBe(5);
    expect(await list({ limit: '500' })).toBe(100);
    expect(await list({ limit: 'abc' })).toBe(50);
  });

  it('GET /kb/commands/linux-rm-rf applique la règle P-2', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/kb/commands/linux-rm-rf').expect(200);
    expect(res.body).toMatchObject({ riskLevel: 'critical', maskedUntilRisksRead: true, copyAllowed: false });
  });

  it('GET /kb/commands/linux-systemctl renvoie alternatives, exemples et sources', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/kb/commands/linux-systemctl').expect(200);
    expect(res.body.alternatives[0].slug).toBe('linux-journalctl');
    expect(res.body.examples.length).toBeGreaterThan(0);
    expect(res.body.sources[0].publisher).toBe('Linux man-pages');
  });

  it('GET /kb/commands/inexistante → 404', () =>
    request(app.getHttpServer()).get('/api/v1/kb/commands/inexistante').expect(404));

  it('POST /diagnostic/analyze : « Mon PC redémarre seul en jeu et chauffe »', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/diagnostic/analyze')
      .send({ platform: 'windows', description: 'Mon PC redémarre seul, surtout en jeu, et il chauffe' })
      .expect(201);
    expect(res.body.sessionId).toEqual(expect.any(String));
    expect(res.body.hypotheses[0].cause).toBe('overheating');
    expect(res.body.hypotheses[0].actionPlan.length).toBeGreaterThan(0);
  });

  it('POST /diagnostic/analyze sur Linux et Docker : causes et indices de la plateforme seulement', async () => {
    const linux = await request(app.getHttpServer())
      .post('/api/v1/diagnostic/analyze')
      .send({ platform: 'linux', description: 'PostgreSQL s’est arrêté', evidence: 'could not write to file "pg_wal/xlogtemp.1": No space left on device' })
      .expect(201);
    expect(linux.body.hypotheses[0].cause).toBe('linux_disk_full');
    expect(linux.body.hypotheses[0].actionPlan[0].command_slug).toBe('linux-df');
    // Le même message existe pour Docker : il ne doit pas apparaître dans les preuves d'un diagnostic Linux.
    expect(linux.body.matchedEvidence.map((e: { name: string }) => e.name)).toEqual(['No space left on device']);

    const docker = await request(app.getHttpServer())
      .post('/api/v1/diagnostic/analyze')
      .send({ platform: 'docker', description: 'Le conteneur redémarre en boucle', evidence: '"OOMKilled": true' })
      .expect(201);
    expect(docker.body.hypotheses[0].cause).toBe('docker_oom');
    expect(docker.body.hypotheses.every((h: { cause: string }) => h.cause.startsWith('docker_'))).toBe(true);
  });

  it('GET /diagnostic/symptoms : par plateforme, 400 sur une plateforme inconnue', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/diagnostic/symptoms?platform=docker').expect(200);
    expect(res.body.map((s: { code: string }) => s.code)).toContain('docker_restart_loop');
    await request(app.getHttpServer()).get('/api/v1/diagnostic/symptoms?platform=amiga').expect(400);
  });

  it('POST /diagnostic/analyze refuse une requête vide', () =>
    request(app.getHttpServer()).post('/api/v1/diagnostic/analyze').send({ platform: 'windows' }).expect(400));
});
