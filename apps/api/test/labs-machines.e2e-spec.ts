import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { ExecResult, LabRuntime, MachineSpec, RuntimeBusyError } from '../src/modules/labs/application/runtime';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const LAB = 'linux-secret-lisible-machine-reelle';

/** Orchestrateur factice : garde les machines créées et répond aux scripts comme le ferait la machine. */
class FakeRuntime extends LabRuntime {
  readonly enabled = true;
  machines = new Map<string, MachineSpec>();
  destroyed: string[] = [];
  fixed = false;
  busy = false;
  gone = false;
  async provision(spec: MachineSpec): Promise<string> {
    if (this.busy) throw new RuntimeBusyError('quota');
    const ref = `lab-${spec.instanceId}`;
    this.machines.set(ref, spec);
    return ref;
  }
  async exec(ref: string, script: string): Promise<ExecResult> {
    if (this.gone || !this.machines.has(ref)) throw new Error('pod introuvable');
    if (script.includes('chmod 640')) this.fixed = true;
    if (script.includes('timeout -s KILL')) {
      const out = script.includes('ls -l') ? '-rw-r--r-- 1 root root 52 /srv/app/.env\n' : '';
      return { output: `${out}\u001e${script.includes('cd /srv/app') ? '/srv/app' : '/root'}`, exitCode: 0 };
    }
    // Vérifications : seule celle sur la configuration passe avant correction.
    const ok = script.startsWith('grep') || this.fixed;
    return { output: '', exitCode: ok ? 0 : 1 };
  }
  async destroy(ref: string): Promise<void> {
    this.destroyed.push(ref);
    this.machines.delete(ref);
  }
}

describeDb('Labs sur machine réelle (e2e)', () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  afterAll(() => pool.end());

  describe('sans orchestrateur', () => {
    let app: INestApplication;
    beforeAll(async () => ({ app } = await createTestApp()));
    afterAll(() => app?.close());

    it('le lab n’apparaît nulle part', async () => {
      const list = (await request(app.getHttpServer()).get('/api/v1/labs').expect(200)).body as { slug: string }[];
      expect(list.map((l) => l.slug)).not.toContain(LAB);
      await request(app.getHttpServer()).get(`/api/v1/labs/${LAB}`).expect(404);
    });
  });

  describe('avec un orchestrateur', () => {
    let app: INestApplication;
    let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
    const runtime = new FakeRuntime();
    const http = () => request(app.getHttpServer());
    beforeAll(async () => ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(LabRuntime).useValue(runtime))));
    afterAll(() => app?.close());

    async function learner() {
      const token = await tokenFor(newIdentity());
      return <T extends request.Test>(r: T) => r.auth(token, { type: 'bearer' });
    }

    it('catalogue, énoncé et vérifications ; la machine est créée et mise en panne au démarrage', async () => {
      const list = (await http().get('/api/v1/labs').expect(200)).body;
      expect(list).toContainEqual(expect.objectContaining({ slug: LAB, runtime: 'container' }));
      const detail = (await http().get(`/api/v1/labs/${LAB}`).expect(200)).body;
      expect(detail.checks).toEqual([
        'La configuration est toujours là', 'L’application (compte appweb) peut toujours la lire',
        'Le compte stagiaire ne peut plus la lire', 'Les autres comptes n’ont plus aucun droit sur le fichier',
      ]);
      expect(JSON.stringify(detail)).not.toMatch(/runuser|chmod 644/);

      const auth = await learner();
      const started = (await auth(http().post(`/api/v1/labs/${LAB}/instances`)).expect(200)).body;
      expect(started.prompt).toBe(`root@${LAB}:~#`);
      const spec = runtime.machines.get(`lab-${started.id}`)!;
      expect(spec).toMatchObject({ imageRef: 'sysmaster-lab-linux', ttlMinutes: 30 });
      expect(spec.setup[0]).toMatch(/chmod 644 \/srv\/app\/\.env/);
    });

    it('commandes, répertoire courant, vérification, résolution ; redémarrer détruit l’ancienne machine', async () => {
      const auth = await learner();
      const { id } = (await auth(http().post(`/api/v1/labs/${LAB}/instances`)).expect(200)).body;
      const cd = (await auth(http().post(`/api/v1/lab-instances/${id}/commands`).send({ command: 'cd /srv/app' })).expect(200)).body;
      expect(cd).toMatchObject({ command: 'cd /srv/app', exitCode: 0, prompt: `root@${LAB}:/srv/app#` });
      const ls = (await auth(http().post(`/api/v1/lab-instances/${id}/commands`).send({ command: 'ls -l /srv/app/.env' })).expect(200)).body;
      expect(ls.output).toContain('-rw-r--r--');
      await auth(http().post(`/api/v1/lab-instances/${id}/commands`).send({ command: 'echo a\nrm -rf /' })).expect(400);

      runtime.fixed = false;
      const before = (await auth(http().post(`/api/v1/lab-instances/${id}/check`)).expect(200)).body;
      expect(before.solved).toBe(false);
      expect(before.checks.map((c: { passed: boolean }) => c.passed)).toEqual([true, false, false, false]);

      await auth(http().post(`/api/v1/lab-instances/${id}/commands`).send({ command: 'chown root:appweb /srv/app/.env && chmod 640 /srv/app/.env' })).expect(200);
      const after = (await auth(http().post(`/api/v1/lab-instances/${id}/check`)).expect(200)).body;
      expect(after).toMatchObject({ solved: true, instance: { status: 'solved', score: 100 } });
      expect(after.instance.transcript.map((e: { command: string }) => e.command)).toContain('cd /srv/app');

      expect(runtime.destroyed).toContain(`lab-${id}`);

      // Repartir d'une machine neuve détruit celle de la session ouverte.
      const first = (await auth(http().post(`/api/v1/labs/${LAB}/instances?fresh=true`)).expect(200)).body;
      const second = (await auth(http().post(`/api/v1/labs/${LAB}/instances?fresh=true`)).expect(200)).body;
      expect(second.id).not.toBe(first.id);
      expect(runtime.destroyed).toContain(`lab-${first.id}`);
      expect(runtime.machines.has(`lab-${second.id}`)).toBe(true);
    });

    it('machine disparue : session fermée ; plus de place : 503', async () => {
      const auth = await learner();
      const { id } = (await auth(http().post(`/api/v1/labs/${LAB}/instances`)).expect(200)).body;
      runtime.gone = true;
      await auth(http().post(`/api/v1/lab-instances/${id}/commands`).send({ command: 'ls' })).expect(410);
      runtime.gone = false;
      expect(runtime.destroyed).toContain(`lab-${id}`);
      const { rows } = await pool.query(`SELECT status, node_ref FROM labs.instances WHERE id = $1`, [id]);
      expect(rows[0]).toEqual({ status: 'expired', node_ref: `lab-${id}` });

      runtime.busy = true;
      const busy = await auth(http().post(`/api/v1/labs/${LAB}/instances?fresh=true`)).expect(503);
      expect(busy.body.message).toMatch(/occupées/);
      runtime.busy = false;
    });
  });
});
