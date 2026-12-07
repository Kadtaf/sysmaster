import { LabContentSchema, type LabContent } from '@sysmaster/contracts';
import { containerIssues, labIssues, rehearsalIssues, replay } from './lab-rules';

const M = 1024 ** 2;

function lab(overrides: Partial<LabContent> = {}): LabContent {
  return LabContentSchema.parse({
    slug: 'lab-regles', title: 'Disque plein', category: 'linux', difficulty: 'beginner', briefMd: 'Le service ne démarre plus.',
    objectives: ['Lire un journal'], hints: ['Regardez df -h'],
    solutionMd: 'Un fichier temporaire remplissait le disque : on le supprime, puis on relance le service. Ensuite, on surveille la place.',
    machine: {
      hostname: 'srv', cwd: '/root', clock: '2026-01-01T00:00:00.000Z', nextPid: 100,
      dirs: ['/root', '/tmp', '/var', '/var/log'],
      files: { '/tmp/gros.bin': { size: 950 * M }, '/var/log/syslog': { size: 1024, content: '' } },
      mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 1024 * M, baseUsedBytes: 50 * M }],
      services: { app: { description: 'App', active: 'failed', enabled: true, process: 'app', ports: [], writes: '/var/log/app.log', journal: [] } },
    },
    validators: [{ description: 'app démarré', check: { kind: 'service_active', service: 'app' } }],
    walkthrough: ['df -h', 'rm /tmp/gros.bin', 'systemctl start app'],
    ...overrides,
  });
}

describe('Règles de publication d’un lab', () => {
  it('un lab complet dont la démarche répare la machine est publiable', () => {
    expect(labIssues(lab())).toEqual([]);
    expect(replay(lab()).steps.map((s) => s.exitCode)).toEqual([0, 0, 0]);
  });

  it('signale une démarche qui ne répare pas, ou qui utilise une commande non simulée', () => {
    const issues = labIssues(lab({ walkthrough: ['vim /etc/x', 'systemctl start app'] }));
    expect(issues.map((i) => i.message)).toEqual([
      'Étape 1 (« vim /etc/x ») : commande non simulée.',
      'La démarche de référence ne répare pas la machine : « app démarré » échoue encore.',
    ]);
  });

  it('exige énoncé, objectifs, indices, solution et démarche', () => {
    const fields = labIssues(lab({ briefMd: '', objectives: [], hints: [], solutionMd: 'court', walkthrough: [] })).map((i) => i.field);
    expect(fields).toEqual(['briefMd', 'objectives', 'hints', 'solutionMd', 'walkthrough']);
  });

  it('vérifie la cohérence de la machine', () => {
    const base = lab();
    const broken = lab({
      machine: { ...base.machine, cwd: '/home/absent', files: { ...base.machine.files, '/opt/x/y': { size: 1 } },
        services: { ...base.machine.services, db: { description: 'DB', active: 'active', enabled: true, process: 'db', ports: [], journal: [] } } },
    });
    expect(labIssues(broken).filter((i) => i.field === 'machine').map((i) => i.message)).toEqual([
      'Le répertoire de départ /home/absent n’existe pas dans la machine.',
      'Le fichier /opt/x/y est dans un répertoire absent de « dirs » (/opt/x).',
      'Le service db est actif mais sans pid.',
    ]);
  });
});

describe('Règles d’un lab sur machine réelle', () => {
  const real = (container?: LabContent['container'], walkthrough = ['chmod 640 /srv/app/.env']) =>
    lab({ runtime: 'container', container, walkthrough, validators: [] });
  const container = {
    imageRef: 'sysmaster-lab-linux' as const,
    setup: [{ name: 'configuration lisible', script: 'chmod 644 /srv/app/.env' }],
    checks: [{ description: 'Les autres ne lisent plus', script: '[ "$(stat -c %a /srv/app/.env)" = 640 ]' }],
  };

  it('complet : rien à redire sans machine (la machine simulée n’est pas examinée)', () => {
    expect(labIssues(real(container))).toEqual([]);
    expect(labIssues({ ...real(container), machine: { ...real(container).machine, cwd: '/absent' } })).toEqual([]);
  });

  it('exige image, scripts de panne, vérifications décrites et démarche', () => {
    expect(containerIssues(real(undefined)).map((i) => i.field)).toEqual(['container']);
    const msgs = containerIssues(real({ ...container, setup: [], checks: [{ description: '', script: ' ' }] }, [])).map((i) => i.message);
    expect(msgs).toEqual([
      'Au moins un script de mise en panne : sans lui, la machine démarre saine.',
      'Vérification 1 : décrivez ce qu’elle contrôle (montré à l’apprenant).',
      'Vérification 1 : script vide.',
      'Démarche de référence manquante : listez les commandes qui réparent la machine.',
    ]);
  });

  it('seules les images de la plateforme sont acceptées', () => {
    expect(() => real({ ...container, imageRef: 'docker.io/x/miner' as never })).toThrow();
  });

  it('répétition : machine pas cassée, commande absente, démarche qui ne répare pas', () => {
    const ok = { atStart: [{ description: 'a', passed: false }], steps: [{ command: 'chmod 640 f', output: '', exitCode: 0 }], afterFix: [{ description: 'a', passed: true }] };
    expect(rehearsalIssues(ok)).toEqual([]);
    expect(rehearsalIssues({ ...ok, atStart: [{ description: 'a', passed: true }] })[0].message).toMatch(/passe déjà toutes les vérifications/);
    const bad = rehearsalIssues({
      atStart: ok.atStart,
      steps: [{ command: 'vim f', output: 'sh: 1: vim: not found\n', exitCode: 127 }, { command: 'chmod 999 f', output: 'chmod: invalid mode', exitCode: 1 }],
      afterFix: [{ description: 'a', passed: false }],
    }).map((i) => i.message);
    expect(bad[0]).toBe('Étape 1 (« vim f ») : commande absente de l’image. sh: 1: vim: not found');
    expect(bad[1]).toBe('Sur une vraie machine, la démarche de référence ne répare pas tout : « a » échoue encore. Étapes en erreur : 2 (code 1 : chmod: invalid mode).');
  });
});
