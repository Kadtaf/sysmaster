/**
 * Graphe de compétences : une compétence peut en exiger d'autres (skills.prerequisites).
 * Les prérequis d'un cours s'en déduisent : ce qu'exigent les compétences qu'il enseigne,
 * sauf ce qu'il enseigne lui-même, rattaché au cours qui l'enseigne le plus.
 * Ce sont des conseils : rien n'est verrouillé (la lecture reste libre).
 */
export interface SkillEdge {
  skill: string;
  requires: string;
}

export interface CourseSkills {
  id: string;
  slug: string;
  title: string;
  /** Code de compétence → nombre de leçons du cours qui l'enseignent. */
  skills: Map<string, number>;
}

export interface CoursePrerequisite {
  id: string;
  slug: string;
  title: string;
  /** Compétences (codes) qui justifient le prérequis, triées. */
  skills: string[];
}

export function coursePrerequisites(target: CourseSkills, edges: SkillEdge[], catalog: CourseSkills[]): CoursePrerequisite[] {
  const taught = new Set(target.skills.keys());
  const required = new Set(edges.filter((e) => taught.has(e.skill) && !taught.has(e.requires)).map((e) => e.requires));
  const byCourse = new Map<string, CoursePrerequisite>();
  for (const code of [...required].sort()) {
    const teacher = catalog
      .filter((c) => c.id !== target.id && c.skills.has(code))
      .sort((a, b) => b.skills.get(code)! - a.skills.get(code)! || a.slug.localeCompare(b.slug))[0];
    if (!teacher) continue; // aucune leçon publiée ne l'enseigne encore
    const entry = byCourse.get(teacher.id) ?? { id: teacher.id, slug: teacher.slug, title: teacher.title, skills: [] };
    entry.skills.push(code);
    byCourse.set(teacher.id, entry);
  }
  return [...byCourse.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

/**
 * Cycle créé si `skill` exigeait désormais `requires` (les autres arêtes restant celles de `edges`) :
 * le chemin [skill, …, skill], ou null. Un cycle rendrait « à faire avant » impossible à suivre.
 */
export function findCycle(skill: string, requires: string[], edges: SkillEdge[]): string[] | null {
  const next = new Map<string, string[]>();
  for (const e of edges) if (e.skill !== skill) next.set(e.skill, [...(next.get(e.skill) ?? []), e.requires]);
  next.set(skill, requires);
  const seen = new Set<string>();
  const walk = (node: string, path: string[]): string[] | null => {
    for (const r of next.get(node) ?? []) {
      if (r === skill) return [...path, r];
      if (seen.has(r)) continue;
      seen.add(r);
      const found = walk(r, [...path, r]);
      if (found) return found;
    }
    return null;
  };
  return walk(skill, [skill]);
}
