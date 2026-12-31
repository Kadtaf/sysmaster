import { CourseContentSchema, PathContentSchema, QuizContentSchema, type CourseContent, type PathContent, type QuizContent } from '@sysmaster/contracts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { courseIssues } from '../src/modules/editorial/domain/course-rules';
import { quizIssues } from '../src/modules/editorial/domain/quiz-rules';

/** Cours déjà en ligne, réécrits en plus complet (seed 024) : contrôle du contenu, sans base de données. */
const seedDir = join(__dirname, '../../../db/seeds');
const read = (f: string) => readFileSync(join(seedDir, f), 'utf8');
const sql = read('024_cours_enrichis.sql');
const drafts = [...sql.matchAll(/seed_revision\('[0-9a-f-]+', '(\w+)', [^,]+, \w+, \$json\$(.*?)\$json\$/gs)].map((m) => ({ kind: m[1], content: JSON.parse(m[2]) as unknown }));
const of = (kind: string) => drafts.filter((d) => d.kind === kind).map((d) => d.content);
const courses = of('course').map((c) => CourseContentSchema.parse(c) as CourseContent);
const quizzes = of('quiz').map((c) => QuizContentSchema.parse(c) as QuizContent);
const paths = of('path').map((c) => PathContentSchema.parse(c) as PathContent);
const lessons = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, course: c.slug }))));

/** Leçons en ligne avant l'enrichissement : leur adresse porte la progression des apprenants. */
const ONLINE: Record<string, string[]> = {
  'linux-ligne-de-commande': ['arborescence', 'lire-les-droits', 'processus-et-signaux', 'sauvegarder-avant-modifier'],
  'linux-systemd': ['systemctl-bases', 'journalctl-diagnostic', 'unite-personnalisee'],
  'linux-reseau': ['interface-et-route', 'dns-ou-reseau', 'service-joignable'],
  'linux-stockage': ['disque-plein-methode', 'liberer-sans-casser'],
};

describe('Cours enrichis : contenu', () => {
  it('garde exactement les leçons en ligne, dans le même ordre', () => {
    expect(Object.fromEntries(courses.map((c) => [c.slug, c.modules.flatMap((m) => m.lessons.map((l) => l.slug))]))).toEqual(ONLINE);
  });

  it('respecte déjà les règles de publication', () => {
    const contenu = ['001_demo.sql', '006_contenu_parcours.sql'].map(read).join('\n');
    const knownSkills = new Set([...contenu.matchAll(/'([a-z]+\.[a-z]+)'/g)].map((m) => m[1]));
    for (const c of courses) expect({ slug: c.slug, issues: courseIssues(c, { knownSkills, lessonsWithProgress: new Map() }) }).toEqual({ slug: c.slug, issues: [] });
    for (const q of quizzes) expect({ slug: q.slug, issues: quizIssues(q, { knownCommands: new Set() }) }).toEqual({ slug: q.slug, issues: [] });
  });

  it('chaque leçon a sa trame complète et 800 à 1 600 mots', () => {
    const parts = ['## Pourquoi', '## Comment', '## Risques', '## Cas réel', '## Atelier', '### Corrigé', '## À retenir', 'Sources : '];
    for (const l of lessons) {
      expect({ lesson: l.slug, missing: parts.filter((p) => !l.contentMd.split('\n').some((line) => line.startsWith(p))) }).toEqual({ lesson: l.slug, missing: [] });
      const words = l.contentMd.split(/\s+/).length;
      expect({ lesson: l.slug, ok: words >= 800 && words <= 1600, words }).toEqual({ lesson: l.slug, ok: true, words });
      expect(l.objectives).toHaveLength(3);
    }
  });

  it('les liens internes mènent à une fiche, un lab ou un quiz qui existe ; chaque quiz est cité par son cours', () => {
    const labs = new Set([...read('007_labs.sql').matchAll(/"slug":"([a-z0-9-]+)"/g)].map((m) => `/labs/${m[1]}`));
    const commands = new Set(['001_demo.sql', '004_kb_completude.sql', '006_contenu_parcours.sql'].flatMap((f) => [...read(f).matchAll(/linux-[a-z-]+/g)].map((m) => `/commandes/${m[0]}`)));
    const quiz = new Set(quizzes.map((q) => `/quiz/${q.slug}`));
    const links = lessons.flatMap((l) => [...l.contentMd.matchAll(/\]\((\/[^)]+)\)/g)].map((m) => m[1]));
    expect(links.filter((h) => !labs.has(h) && !commands.has(h) && !quiz.has(h))).toEqual([]);
    for (const c of courses) {
      const text = c.modules.flatMap((m) => m.lessons).at(-1)!.contentMd;
      expect(text).toContain(`/quiz/entrainement-${c.slug}`);
    }
    expect(quiz.size).toBe(courses.length);
  });

  it('dix questions par quiz, réservées à l’entraînement, sans bonne réponse toujours à la même place', () => {
    expect(quizzes.every((q) => q.practiceOnly && q.questions.length === 10)).toBe(true);
    const single = quizzes.flatMap((q) => q.questions).filter((q) => q.type === 'single');
    for (const letter of ['a', 'b', 'c', 'd']) expect(single.filter((q) => q.answer[0] === letter).length / single.length).toBeLessThan(0.45);
  });

  it('les heures du parcours sont la somme de ses leçons', () => {
    const minutes = lessons.filter((l) => paths[0].courses.includes(l.course)).reduce((n, l) => n + l.estMinutes!, 0);
    expect(paths[0]).toMatchObject({ slug: 'administrateur-linux', estHours: Math.round(minutes / 60) });
  });
});
