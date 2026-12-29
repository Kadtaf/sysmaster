import type { FrameworkContent, FrameworkProblem, PublicFrameworkDto } from '@sysmaster/contracts';

/**
 * Ce qui empêche de publier un référentiel : il doit décrire ce qui est réellement évalué. Chaque
 * compétence a une preuve (examen ou lab exigé), et chaque lab exigé évalue une compétence.
 */
export function frameworkProblems(content: FrameworkContent, requiredLabs: string[]): FrameworkProblem[] {
  const required = new Set(requiredLabs);
  const skills = content.domains.flatMap((d) => d.skills);
  const cited = new Set(skills.flatMap((s) => s.labs));
  return [
    ...skills.filter((s) => !s.exam && s.labs.length === 0).map((s) => ({ kind: 'no_proof' as const, ref: s.code })),
    ...[...cited].filter((l) => !required.has(l)).map((ref) => ({ kind: 'unknown_lab' as const, ref })),
    ...requiredLabs.filter((l) => !cited.has(l)).map((ref) => ({ kind: 'uncovered_lab' as const, ref })),
  ];
}

/** Référentiel publié dans la langue demandée, avec l'intitulé des labs (à défaut, leur identifiant). */
export function publicFramework(
  f: { label: string; version: number; content: FrameworkContent } | null,
  locale: 'fr' | 'en',
  labs: { slug: string; title: string }[],
): PublicFrameworkDto | null {
  if (!f) return null;
  const titles = new Map(labs.map((l) => [l.slug, l.title]));
  return {
    label: f.label,
    version: f.version,
    domains: f.content.domains.map((d) => ({
      title: d.title[locale],
      skills: d.skills.map((s) => ({ statement: s.statement[locale], exam: s.exam, labs: s.labs.map((l) => titles.get(l) ?? l) })),
    })),
  };
}
