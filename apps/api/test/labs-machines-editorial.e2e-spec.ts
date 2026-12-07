import { INestApplication } from '@nestjs/common';
import type { LabContent } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { ExecResult, LabRuntime, MachineSpec } from '../src/modules/labs/application/runtime';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const DEMO = 'linux-secret-lisible-machine-reelle';

/**
 * Machine factice : la panne (chmod 644) puis la correction (chmod 640) changent le résultat des
 * vérifications ; une commande inconnue de l'image rend 127.
 */
class FakeRuntime extends LabRuntime {
  readonly enabled = true;
  provisioned: MachineSpec[] = [];
  destroyed: string[] = [];
  private mode = new Map<string, string>();
  async provision(spec: MachineSpec): Promise<string> {
    const ref = `lab-${spec.instanceId}`;
    this.provisioned.push(spec);
    this.mode.set(ref, spec.setup.some((s) => s.includes('chmod 644')) ? '644' : '640');
    return ref;
  }
  async exec(ref: string, script: string): Promise<ExecResult> {
    if (script.includes('timeout -s KILL')) {
      if (script.includes('vim')) return { output: 'sh: 1: vim: not found\n\u001e/root', exitCode: 127 };
      if (script.includes('chmod 640')) this.mode.set(ref, '640');
      return { output: '\u001e/root', exitCode: 0 };
    }
    return { output: '', exitCode: script.includes('640') && this.mode.get(ref) !== '640' ? 1 : 0 };
  }
  async destroy(ref: string): Promise<void> {
    this.destroyed.push(ref);
  }
}

describeDb('Back-office : labs sur machine réelle (e2e)', () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const slug = `lab-reel-${Date.now().toString(36)}`;
  afterAll(async () => {
    await pool.query(`DELETE FROM labs.lab_templates WHERE slug = $1`, [slug]);
    await pool.end();
  });

  // La machine simulée reste dans le contenu (formulaire commun), ignorée pour une machine réelle.
  const blankMachine = {
    hostname: 'web01', cwd: '/root', clock: '2026-01-15T09:00:00.000Z', nextPid: 1200, dirs: ['/root'], files: {},
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 21474836480, baseUsedBytes: 5368709120 }], services: {},
  };
  const content = (over: Partial<LabContent> = {}): Partial<LabContent> => ({
    machine: blankMachine as LabContent['machine'], validators: [], runtime: 'container', slug, title: 'Lab réel de test', category: 'linux', difficulty: 'beginner', ttlMinutes: 30,
    briefMd: 'Un fichier de configuration est lisible par tous.', objectives: ['Lire les droits'], hints: ['ls -l'],
    solutionMd: 'Le fichier était en 644 : on le donne au groupe de l’application et on retire la lecture aux autres, avec chmod 640.',
    container: {
      imageRef: 'sysmaster-lab-linux',
      setup: [{ name: 'configuration lisible', script: 'mkdir -p /srv/app && touch /srv/app/.env && chmod 644 /srv/app/.env' }],
      checks: [{ description: 'Les autres ne lisent plus', script: '[ "$(stat -c %a /srv/app/.env)" = 640 ]' }],
    },
    walkthrough: ['ls -l /srv/app/.env', 'chmod 640 /srv/app/.env'],
    ...over,
  });

  describe('sans orchestrateur', () => {
    let app: INestApplication;
    let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
    beforeAll(async () => ({ app, tokenFor } = await createTestApp()));
    afterAll(() => app?.close());

    it('le brouillon s’écrit et se garde, mais ne se soumet pas sans vraie machine pour le répéter', async () => {
      const author = await tokenFor(newIdentity(), ['author']);
      const as = (r: request.Test) => r.auth(author, { type: 'bearer' });
      const http = () => request(app.getHttpServer());
      const draft = (await as(http().post('/api/v1/editorial/revisions').send({ kind: 'lab' })).expect(201)).body.id;
      const saved = (await as(http().put(`/api/v1/editorial/revisions/${draft}`).send(content())).expect(200)).body;
      expect(saved.issues).toEqual([]);
      expect(saved.content.container.setup).toHaveLength(1);
      const refused = await as(http().post(`/api/v1/editorial/revisions/${draft}/submit`)).expect(422);
      expect(refused.body.issues).toEqual([expect.objectContaining({ field: 'runtime', message: expect.stringMatching(/labs\.real/) })]);
      await as(http().put(`/api/v1/editorial/revisions/${draft}`).send(content({ container: { ...content().container!, imageRef: 'alpine' as never } }))).expect(400);
      await as(http().post(`/api/v1/editorial/revisions/${draft}/withdraw`)).expect(200);
    });
  });

  describe('avec un orchestrateur', () => {
    let app: INestApplication;
    let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
    const runtime = new FakeRuntime();
    const http = () => request(app.getHttpServer());
    beforeAll(async () => ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(LabRuntime).useValue(runtime))));
    afterAll(() => app?.close());

    it('répété sur une machine avant soumission et publication, puis jouable ; les scripts sont écrits dans l’ordre', async () => {
      const author = await tokenFor(newIdentity(), ['author']);
      const reviewer = await tokenFor(newIdentity(), ['reviewer']);
      const as = (t: string) => (r: request.Test) => r.auth(t, { type: 'bearer' });
      const draft = (await as(author)(http().post('/api/v1/editorial/revisions').send({ kind: 'lab' })).expect(201)).body.id;

      // Démarche qui ne répare pas, avec une commande absente de l'image.
      await as(author)(http().put(`/api/v1/editorial/revisions/${draft}`).send(content({ walkthrough: ['vim /srv/app/.env'] }))).expect(200);
      const refused = (await as(author)(http().post(`/api/v1/editorial/revisions/${draft}/submit`)).expect(422)).body.issues.map((i: { message: string }) => i.message);
      expect(refused).toEqual([
        'Étape 1 (« vim /srv/app/.env ») : commande absente de l’image. sh: 1: vim: not found',
        'Sur une vraie machine, la démarche de référence ne répare pas tout : « Les autres ne lisent plus » échoue encore.',
      ]);
      // Machine qui n'est pas en panne au départ.
      await as(author)(http().put(`/api/v1/editorial/revisions/${draft}`).send(content({ container: { ...content().container!, setup: [{ name: 'rien', script: 'true' }] } }))).expect(200);
      const healthy = (await as(author)(http().post(`/api/v1/editorial/revisions/${draft}/submit`)).expect(422)).body.issues;
      expect(healthy[0].message).toMatch(/passe déjà toutes les vérifications/);

      await as(author)(http().put(`/api/v1/editorial/revisions/${draft}`).send(content())).expect(200);
      await as(author)(http().post(`/api/v1/editorial/revisions/${draft}/submit`)).expect(200);
      await as(reviewer)(http().post(`/api/v1/editorial/revisions/${draft}/review`).send({ decision: 'approve' })).expect(200);
      // Chaque répétition a eu sa machine, toutes détruites.
      const rehearsals = runtime.provisioned.filter((p) => p.labSlug === slug);
      expect(rehearsals.length).toBe(4);
      expect(runtime.destroyed.length).toBeGreaterThanOrEqual(4);

      const t = (await pool.query(`SELECT id, runtime, image_ref, simulation, walkthrough, status FROM labs.lab_templates WHERE slug = $1`, [slug])).rows[0];
      expect(t).toMatchObject({ runtime: 'container', image_ref: 'sysmaster-lab-linux', simulation: null, walkthrough: content().walkthrough, status: 'published' });
      const fault = (await pool.query(`SELECT name, position FROM labs.fault_scenarios WHERE template_id = $1`, [t.id])).rows;
      expect(fault).toEqual([{ name: 'configuration lisible', position: 1 }]);

      const detail = (await http().get(`/api/v1/labs/${slug}`).expect(200)).body;
      expect(detail).toMatchObject({ runtime: 'container', checks: ['Les autres ne lisent plus'] });

      // Une nouvelle révision reprend la machine réelle ; son type ne change pas.
      const again = (await as(author)(http().post('/api/v1/editorial/revisions').send({ kind: 'lab', from: slug })).expect(201)).body.id;
      const rev = (await as(author)(http().get(`/api/v1/editorial/revisions/${again}`)).expect(200)).body;
      expect(rev.content).toMatchObject({ runtime: 'container', container: content().container, walkthrough: content().walkthrough });
      expect(rev.issues).toEqual([]);
      const switched = (await as(author)(http().put(`/api/v1/editorial/revisions/${again}`).send({ ...rev.content, runtime: 'simulation' })).expect(200)).body;
      expect(switched.issues).toContainEqual(expect.objectContaining({ field: 'runtime' }));
      await as(author)(http().post(`/api/v1/editorial/revisions/${again}/withdraw`)).expect(200);
    });

    it('le lab de démonstration se rouvre dans le back-office avec sa démarche', async () => {
      const author = await tokenFor(newIdentity(), ['author']);
      const as = (r: request.Test) => r.auth(author, { type: 'bearer' });
      const id = (await as(http().post('/api/v1/editorial/revisions').send({ kind: 'lab', from: DEMO })).expect(201)).body.id;
      const rev = (await as(http().get(`/api/v1/editorial/revisions/${id}`)).expect(200)).body;
      expect(rev.content.container.checks).toHaveLength(4);
      expect(rev.content.walkthrough).toContain('chmod 640 /srv/app/.env');
      expect(rev.issues).toEqual([]);
      await as(http().post(`/api/v1/editorial/revisions/${id}/withdraw`)).expect(200);
    });
  });
});
