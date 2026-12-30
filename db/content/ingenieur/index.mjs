// Formation « Ingénieur systèmes et infrastructures » (plan : docs/10-formation-ingenieur.md).
// Tout ce qui est ici est un BROUILLON rédigé avec une IA : le seed 023 le dépose dans la file de
// relecture du back-office (/editorial), et rien n'est public avant qu'une personne l'approuve.
import { readCourse } from './lecteur.mjs';
import labsBloc1 from './bloc-1/labs.mjs';
import quizBloc1 from './bloc-1/quiz.mjs';

const course = (path) => readCourse(new URL(path, import.meta.url));

/** Compétences ajoutées par la formation, et ce qu'il vaut mieux connaître avant. */
export const skills = [
  { code: 'linux.kernel', name: 'Noyau, mémoire et isolation Linux', platform: 'linux', requires: ['linux.processes', 'linux.systemd'] },
  { code: 'linux.performance', name: 'Analyse des performances Linux', platform: 'linux', requires: ['linux.kernel', 'linux.storage'] },
  { code: 'linux.security', name: 'Durcissement d’un serveur Linux', platform: 'linux', requires: ['linux.permissions', 'linux.systemd', 'linux.network'] },
];

export const courses = [
  course('./bloc-1/1-noyau-processus.md'),
  course('./bloc-1/2-systemd-avance.md'),
  course('./bloc-1/3-performances.md'),
  course('./bloc-1/4-stockage-avance.md'),
  course('./bloc-1/5-durcissement.md'),
];
export const quizzes = [...quizBloc1];
export const labs = [...labsBloc1];

const minutes = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons)).reduce((n, l) => n + l.estMinutes, 0);

/** Le parcours grandit d'un bloc à chaque livraison ; ses heures sont la somme des leçons, arrondie à l'heure. */
export const path = {
  slug: 'ingenieur-systemes-infrastructures',
  title: 'Ingénieur systèmes et infrastructures',
  summary: 'Préparation au métier d’ingénieur systèmes : comprendre, mesurer, automatiser et concevoir une infrastructure. Bloc 1 sur 8 disponible : Linux avancé et performances. Prérequis : le niveau du parcours Administrateur Linux. Formation privée SysMaster : ni un diplôme d’État, ni un titre enregistré.',
  career: 'systems_engineer',
  difficulty: 'advanced',
  estHours: Math.round(minutes / 60),
  courses: courses.map((c) => c.slug),
};
