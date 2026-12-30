import { CourseContentSchema, LabContentSchema, PathContentSchema, QuizContentSchema, type CourseContent, type LabContent, type PathContent, type QuizContent } from '@sysmaster/contracts';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { courseIssues } from '../src/modules/editorial/domain/course-rules';
import { labIssues, replay } from '../src/modules/editorial/domain/lab-rules';
import { quizIssues } from '../src/modules/editorial/domain/quiz-rules';
import { evaluate, specIssues, type SimulationSpec } from '../src/modules/labs/domain/lab';
import type { MachineState } from '../src/modules/labs/domain/machine';
import { run } from '../src/modules/labs/domain/shell';

/**
 * Formation « Ingénieur systèmes » (seed 023) : les brouillons déposés en relecture respectent déjà les
 * règles de publication, et les labs refusent les fausses bonnes solutions. Sans base de données.
 */
const root = join(__dirname, '../../..');
const sql = readFileSync(join(root, 'db/seeds/023_formation_ingenieur.sql'), 'utf8');
const drafts = [...sql.matchAll(/seed_draft\('[0-9a-f-]+', '(\w+)', \$json\$(.*?)\$json\$/gs)].map((m) => ({ kind: m[1], content: JSON.parse(m[2]) as unknown }));
const of = (kind: string) => drafts.filter((d) => d.kind === kind).map((d) => d.content);
const courses = of('course').map((c) => CourseContentSchema.parse(c) as CourseContent);
const quizzes = of('quiz').map((c) => QuizContentSchema.parse(c) as QuizContent);
const labs = of('lab').map((c) => LabContentSchema.parse(c) as LabContent);
const paths = of('path').map((c) => PathContentSchema.parse(c) as PathContent);
const lessons = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, course: c.slug }))));

function play(slug: string, commands: string[]) {
  const lab = labs.find((l) => l.slug === slug)!;
  let state = lab.machine as MachineState;
  const out = commands.map((c) => {
    const r = run(state, c);
    state = r.state;
    return r.output;
  });
  return { state, out, failing: evaluate(state, lab.validators as SimulationSpec['validators']).filter((v) => !v.passed).map((v) => v.description) };
}
const dropin = (service: string, lines: string, file = '90-essai.conf') => [
  `mkdir -p /etc/systemd/system/${service}.service.d`, `echo -e '[Service]\\n${lines}' > /etc/systemd/system/${service}.service.d/${file}`, 'systemctl daemon-reload', `systemctl restart ${service}`,
];

describe('Formation Ingénieur : brouillons du bloc 1', () => {
  it('cinq cours, cinq quiz, quatre labs et un parcours', () => {
    expect([courses.length, quizzes.length, labs.length, paths.length]).toEqual([5, 5, 4, 1]);
    expect(paths[0].courses).toEqual(courses.map((c) => c.slug));
  });

  it('chaque cours, quiz et lab respecte déjà les règles de publication', () => {
    const contenu = ['001_demo.sql', '006_contenu_parcours.sql', '023_formation_ingenieur.sql'].map((f) => readFileSync(join(root, 'db/seeds', f), 'utf8')).join('\n');
    const knownSkills = new Set([...contenu.matchAll(/'([a-z]+\.[a-z]+)'/g)].map((m) => m[1]));
    for (const c of courses) expect({ slug: c.slug, issues: courseIssues(c, { knownSkills, lessonsWithProgress: new Map() }) }).toEqual({ slug: c.slug, issues: [] });
    for (const q of quizzes) expect({ slug: q.slug, issues: quizIssues(q, { knownCommands: new Set() }) }).toEqual({ slug: q.slug, issues: [] });
    for (const l of labs) expect({ slug: l.slug, issues: labIssues(l) }).toEqual({ slug: l.slug, issues: [] });
  });

  it('chaque leçon dit pourquoi et quels risques ; celles à étudier ont un atelier corrigé et des sources', () => {
    for (const l of lessons) {
      const has = (re: RegExp) => re.test(l.contentMd);
      expect({ lesson: l.slug, why: has(/^## Pourquoi/m), risks: has(/^## Risques/m) }).toEqual({ lesson: l.slug, why: true, risks: true });
      if (['reading', 'interactive'].includes(l.type) && l.slug !== 'laboratoire-personnel') {
        expect({ lesson: l.slug, workshop: has(/^## Atelier/m), key: has(/^### Corrigé/m), sources: has(/^Sources : /m) }).toEqual({ lesson: l.slug, workshop: true, key: true, sources: true });
      }
    }
  });

  it('les liens internes mènent à un quiz ou à un lab livré avec la formation', () => {
    const known = new Set([...quizzes.map((q) => `/quiz/${q.slug}`), ...labs.map((l) => `/labs/${l.slug}`)]);
    const links = lessons.flatMap((l) => [...l.contentMd.matchAll(/\]\((\/[^)]+)\)/g)].map((m) => m[1]));
    expect(links.filter((h) => !known.has(h))).toEqual([]);
    expect([...known].filter((h) => !links.includes(h))).toEqual([]); // rien d'orphelin
  });

  it('les durées annoncées sont la somme des leçons', () => {
    const minutes = lessons.reduce((n, l) => n + l.estMinutes!, 0);
    expect(paths[0].estHours).toBe(Math.round(minutes / 60));
  });

  it('les quiz sont réservés à l’entraînement, et la bonne réponse n’est pas toujours à la même place', () => {
    expect(quizzes.every((q) => q.practiceOnly)).toBe(true);
    const single = quizzes.flatMap((q) => q.questions).filter((q) => q.type === 'single');
    const share = (letter: string) => single.filter((q) => q.answer[0] === letter).length / single.length;
    for (const letter of ['a', 'b', 'c', 'd']) expect(share(letter)).toBeLessThan(0.45);
  });

  it('le plan de la formation existe', () => {
    expect(existsSync(join(root, 'docs/10-formation-ingenieur.md'))).toBe(true);
  });
});

describe('Formation Ingénieur : labs du bloc 1', () => {
  it('toutes les étapes des démarches de référence réussissent', () => {
    for (const l of labs) {
      const { steps } = replay(l);
      // « systemctl status » d'un service arrêté sort avec 3, comme en vrai.
      expect({ slug: l.slug, codes: steps.filter((s) => ![0, 3].includes(s.exitCode)) }).toEqual({ slug: l.slug, codes: [] });
    }
  });

  describe('lenteur du site', () => {
    const slug = 'ing-linux-lenteur-methode-use';
    const slow = 'L’indexation cède la ressource disputée au site';

    it('les mesures désignent le disque, et changent après la correction', () => {
      const { out, failing } = play(slug, ['iostat -xz 1', 'pidstat -d 1', ...dropin('indexeur', 'IOWeight=20'), 'iostat -xz 1']);
      expect(out[0]).toMatch(/100\.00/);
      expect(out[1]).toMatch(/37820.*indexeur/);
      expect(out.at(-1)).not.toMatch(/100\.00/);
      expect(failing).toEqual([]);
    });

    it('arrêter l’indexation, peser sur le processeur ou oublier daemon-reload ne suffit pas', () => {
      expect(play(slug, ['systemctl stop indexeur']).failing).toEqual(expect.arrayContaining(['L’indexation du catalogue tourne toujours', slow]));
      expect(play(slug, dropin('indexeur', 'CPUWeight=20')).failing).toEqual([slow]);
      expect(play(slug, dropin('indexeur', 'IOWeight=20').filter((c) => c !== 'systemctl daemon-reload')).failing).toEqual([slow]);
    });

    it('modifier l’unité du paquet est refusé', () => {
      const { failing } = play(slug, ["sed -i 's/IOWeight=1000/IOWeight=20/' /lib/systemd/system/indexeur.service", 'systemctl daemon-reload', 'systemctl restart indexeur']);
      expect(failing).toEqual(['L’unité livrée par le paquet n’a pas été modifiée']);
    });
  });

  describe('mémoire et voisin bruyant', () => {
    const slug = 'ing-linux-memoire-voisin-bruyant';
    const bound = 'La fuite ne peut plus emporter la machine, et le travail normal reste possible';

    it('relancer la base seule, ou réduire sa mémoire, ne règle rien', () => {
      expect(play(slug, ['systemctl start postgresql']).failing).toEqual([bound]);
      expect(play(slug, ["sed -i 's/shared_buffers = 4GB/shared_buffers = 1GB/' /etc/postgresql/postgresql.conf", 'systemctl start postgresql']).failing)
        .toEqual([bound, 'La configuration de PostgreSQL est inchangée']);
    });

    it('une limite trop basse tue le rapport, une limite trop haute ne protège pas, une limite raisonnable passe', () => {
      expect(play(slug, [...dropin('rapport', 'MemoryMax=512M'), 'systemctl start postgresql']).failing).toEqual(['Le service de rapports tourne', bound]);
      expect(play(slug, [...dropin('rapport', 'MemoryMax=12G'), 'systemctl start postgresql']).failing).toEqual([bound]);
      expect(play(slug, [...dropin('rapport', 'MemoryMax=2G'), 'systemctl start postgresql']).failing).toEqual([]);
    });
  });

  describe('volume ext4', () => {
    const slug = 'ing-linux-lvm-agrandir-ext4';
    it('oublier le système de fichiers ou vider la réserve échoue ; les deux commandes séparées conviennent', () => {
      expect(play(slug, ['lvextend -L +30G /dev/vg_bdd/lv_mysql']).failing).toEqual(['Le volume de la base est sous 60 % d’occupation']);
      expect(play(slug, ['lvextend -r -l +100%FREE /dev/vg_bdd/lv_mysql']).failing).toEqual(['Au moins 20 Gio restent libres pour la sauvegarde']);
      expect(play(slug, ['lvextend -L 70G /dev/vg_bdd/lv_mysql', 'resize2fs /dev/vg_bdd/lv_mysql']).failing).toEqual([]);
    });
  });

  describe('fermer les mots de passe SSH', () => {
    const slug = 'ing-linux-durcir-ssh';
    const close = ["sed -i 's/PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config", "sed -i 's/PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config"];
    it('fermer sans vérifier exclut Lina ; ne pas recharger laisse tout ouvert', () => {
      expect(play(slug, [...close, 'systemctl reload ssh']).failing).toEqual(['Lina se connecte avec sa clé']);
      expect(play(slug, ['chmod 600 /home/lina/.ssh/authorized_keys', ...close]).failing).toEqual(['Personne ne se connecte par mot de passe', 'root ne se connecte plus directement']);
    });
  });

  it('une mesure sans valeur par défaut est signalée, et une mesure non décrite le dit', () => {
    const lab = labs.find((l) => l.slug === 'ing-linux-lenteur-methode-use')!;
    const machine = { ...lab.machine, observations: lab.machine.observations!.filter((o) => o.when) } as MachineState;
    expect(specIssues({ machine, validators: lab.validators as SimulationSpec['validators'] }).some((i) => i.includes('sans condition'))).toBe(true);
    const r = run(labs.find((l) => l.slug === 'ing-linux-durcir-ssh')!.machine as MachineState, 'vmstat 1');
    expect([r.exitCode, r.output]).toEqual([1, 'vmstat : ce lab ne décrit pas cette mesure.']);
  });
});
