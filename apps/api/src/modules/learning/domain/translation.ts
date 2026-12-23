// Cours traduits (migration 040). Le cours français fait foi : la traduction ne remplace que
// les textes, et seulement là où elle correspond encore à la structure française (même nombre
// de modules, leçon de même identifiant, même nombre d'objectifs). Le reste reste en français.
import type { ContentTranslationInfo } from '@sysmaster/contracts';

export interface CourseTranslationContent {
  title: string;
  summary: string;
  modules?: string[];
  lessons?: Record<string, { title: string; objectives?: string[]; contentMd?: string }>;
}

export interface PathTranslationContent {
  title: string;
  summary: string;
  career?: string;
}

interface TranslatableOutline {
  title: string;
  summary: string;
  modules: { title: string; lessons: { slug: string; title: string }[] }[];
}

export function applyCourseTranslation<T extends TranslatableOutline>(fr: T, tr: CourseTranslationContent | null): T {
  if (!tr) return fr;
  const modulesMatch = tr.modules?.length === fr.modules.length;
  return {
    ...fr,
    title: tr.title || fr.title,
    summary: tr.summary || fr.summary,
    modules: fr.modules.map((m, i) => ({
      ...m,
      title: (modulesMatch && tr.modules![i]) || m.title,
      lessons: m.lessons.map((l) => ({ ...l, title: tr.lessons?.[l.slug]?.title || l.title })),
    })),
  };
}

export function applyLessonTranslation(
  fr: { contentMd: string; objectives: string[] },
  tr: { objectives?: string[]; contentMd?: string } | null | undefined,
): { contentMd: string; objectives: string[] } {
  if (!tr) return fr;
  return {
    contentMd: tr.contentMd || fr.contentMd,
    objectives: tr.objectives?.length === fr.objectives.length ? tr.objectives : fr.objectives,
  };
}

/** reviewed : relue par une personne du métier ; outdated : le texte français a changé depuis. */
export function contentTranslationInfo(reviewed: boolean, sourceFingerprint: string, currentFingerprint: string): ContentTranslationInfo {
  return { locale: 'en', reviewed, outdated: sourceFingerprint !== currentFingerprint };
}
