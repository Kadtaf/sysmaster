// Cours DÉJÀ PUBLIÉS, réécrits en plus complet (docs/10, section 7).
// Le seed 024 les dépose comme révisions en relecture : l'ancien texte reste en ligne tant que
// personne n'a approuvé. Mêmes adresses de leçons qu'avant, donc même progression des apprenants.
import { readCourse } from '../ingenieur/lecteur.mjs';
import quizLinux from './linux/quiz.mjs';

const course = (path) => readCourse(new URL(path, import.meta.url));

/**
 * `base` est l'empreinte (learning.course_fingerprint) du texte que l'on remplace. Si le cours en
 * ligne a changé depuis, dans le back-office, la révision n'est pas proposée : elle écraserait ce travail.
 */
export const courses = [
  { base: '6065abd2429ad3092138278bd63786b8', content: course('./linux/1-ligne-de-commande.md') },
  { base: '3af152893c7e83a1bebf200e16a53eab', content: course('./linux/2-systemd.md') },
  { base: 'f03fb8ef997e34c10ef194e1e983ff75', content: course('./linux/3-reseau.md') },
  { base: 'f4421ec2e824f78f36f1175585bb7c9f', content: course('./linux/4-stockage.md') },
];
export const quizzes = [...quizLinux];

const hours = (slugs) => {
  const lessons = slugs.flatMap((s) => courses.find((c) => c.content.slug === s).content.modules.flatMap((m) => m.lessons));
  return Math.round(lessons.reduce((n, l) => n + l.estMinutes, 0) / 60);
};
const linux = ['linux-ligne-de-commande', 'linux-systemd', 'linux-reseau', 'linux-stockage'];

/** Parcours dont tous les cours sont enrichis : heures réelles, et résumé limité à ce qui est enseigné. */
export const paths = [
  {
    base: 'ba9f8d557466f9a65beb0442809d86c9',
    baseHours: 160,
    content: {
      slug: 'administrateur-linux',
      title: 'Devenir administrateur Linux',
      summary: 'Ligne de commande, droits, processus, services systemd, journaux, réseau et stockage, sur Debian, Ubuntu et Rocky Linux. Chaque leçon se termine par un atelier corrigé, chaque cours par un quiz.',
      career: 'sysadmin',
      difficulty: 'intermediate',
      estHours: hours(linux),
      courses: linux,
    },
  },
];
