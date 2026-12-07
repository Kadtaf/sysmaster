import { LabRehearsal } from './rehearsal';
import { ExecResult, LabRuntime, MachineSpec } from './runtime';

/** Machine factice : « corrigée » dès qu'une commande contient chmod 640. */
class Fake extends LabRuntime {
  readonly enabled = true;
  specs: MachineSpec[] = [];
  scripts: string[] = [];
  destroyed: string[] = [];
  fixed = false;
  failExec = false;
  async provision(spec: MachineSpec) {
    this.specs.push(spec);
    return 'lab-1';
  }
  async exec(_ref: string, script: string): Promise<ExecResult> {
    if (this.failExec) throw new Error('pod perdu');
    this.scripts.push(script);
    if (script.includes('timeout -s KILL')) {
      if (script.includes('chmod 640')) this.fixed = true;
      return { output: 'fait\n\u001e/srv/app', exitCode: 0 };
    }
    return { output: '', exitCode: this.fixed ? 0 : 1 };
  }
  async destroy(ref: string) {
    this.destroyed.push(ref);
  }
}

const spec = {
  slug: 'lab-x', imageRef: 'sysmaster-lab-linux', setup: ['chmod 644 /srv/app/.env'],
  checks: [{ description: 'droits corrects', script: 'test ok' }], walkthrough: ['cd /srv/app', 'chmod 640 .env'],
};

describe('Répétition d’un lab sur machine réelle', () => {
  it('panne, démarche puis vérifications, sur une machine éphémère détruite ensuite', async () => {
    const rt = new Fake();
    const r = await new LabRehearsal(rt).run(spec);
    expect(rt.specs[0]).toMatchObject({ labSlug: 'lab-x', imageRef: 'sysmaster-lab-linux', setup: spec.setup, ttlMinutes: 10 });
    expect(r.atStart).toEqual([{ description: 'droits corrects', passed: false }]);
    expect(r.steps).toEqual([
      { command: 'cd /srv/app', output: 'fait\n', exitCode: 0 },
      { command: 'chmod 640 .env', output: 'fait\n', exitCode: 0 },
    ]);
    expect(r.afterFix).toEqual([{ description: 'droits corrects', passed: true }]);
    expect(rt.destroyed).toEqual(['lab-1']);
  });

  it('la machine est détruite même si elle cesse de répondre', async () => {
    const rt = new Fake();
    rt.failExec = true;
    await expect(new LabRehearsal(rt).run(spec)).rejects.toThrow('pod perdu');
    expect(rt.destroyed).toEqual(['lab-1']);
  });
});
