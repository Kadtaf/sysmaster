// Lit un cours rédigé en Markdown (un fichier par cours). Format :
//
//   === cours <identifiant>
//   titre: …            resume: …            niveau: advanced        plateforme: linux
//   === module <titre>
//   === lecon <identifiant> | <titre> | <type> | atelier=<minutes> | <compétence>, <compétence>
//   - objectif
//   ---
//   Markdown de la leçon
//
// La durée affichée n'est jamais saisie : elle se calcule (lecture + atelier), pour ne pas annoncer
// un temps de travail que le contenu ne justifie pas.
import { readFileSync } from 'node:fs';

/** Lecture attentive d'un texte technique, commandes comprises : 130 mots par minute. */
export const WORDS_PER_MINUTE = 130;

export function estimate(contentMd, workshop) {
  const words = contentMd.split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.ceil((words / WORDS_PER_MINUTE + workshop) / 5) * 5);
}

export function readCourse(url) {
  const text = readFileSync(url, 'utf8').replaceAll('\r\n', '\n');
  const course = { modules: [], isPremium: false };
  for (const part of text.split(/^=== /m).slice(1)) {
    const nl = part.indexOf('\n');
    const head = part.slice(0, nl).trim();
    const body = part.slice(nl + 1);
    const [kind] = head.split(' ');
    const rest = head.slice(kind.length).trim();
    if (kind === 'cours') {
      const meta = Object.fromEntries(body.split('\n').filter((l) => l.includes(':')).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
      Object.assign(course, { slug: rest, title: meta.titre, summary: meta.resume, platform: meta.plateforme, difficulty: meta.niveau });
    } else if (kind === 'module') {
      course.modules.push({ title: rest, lessons: [] });
    } else if (kind === 'lecon') {
      const [slug, title, type, workshop, skills] = rest.split('|').map((s) => s.trim());
      const minutes = Number(/^atelier=(\d+)$/.exec(workshop ?? '')?.[1]);
      if (!skills || Number.isNaN(minutes)) throw new Error(`${course.slug} : en-tête de leçon illisible « ${rest} »`);
      const cut = body.indexOf('\n---\n');
      if (cut < 0) throw new Error(`${course.slug}/${slug} : séparateur --- manquant après les objectifs`);
      const objectives = body.slice(0, cut).split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim());
      const contentMd = body.slice(cut + 5).trim();
      course.modules.at(-1).lessons.push({
        slug, title, type, estMinutes: estimate(contentMd, minutes), objectives, contentMd, skills: skills.split(',').map((s) => s.trim()),
      });
    } else throw new Error(`${url} : section inconnue « ${head} »`);
  }
  for (const f of ['slug', 'title', 'summary', 'platform', 'difficulty']) if (!course[f]) throw new Error(`${url} : ${f} manquant`);
  const { modules, isPremium, ...meta } = course;
  return { ...meta, isPremium, modules };
}
