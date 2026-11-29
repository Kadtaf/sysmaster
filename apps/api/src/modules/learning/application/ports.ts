import type { EnrollmentDto, LearningPathSummary, LessonType, Difficulty, Platform, SkillNodeDto } from '@sysmaster/contracts';
import type { CourseSkills, SkillEdge } from '../domain/prerequisites';

export interface PathRecord extends LearningPathSummary {
  id: string;
  courses: {
    id: string;
    slug: string;
    title: string;
    summary: string;
    platform: Platform;
    difficulty: Difficulty;
    isPremium: boolean;
    lessonIds: string[];
  }[];
}

export interface OutlineLesson {
  id: string;
  slug: string;
  title: string;
  type: LessonType;
  estMinutes: number | null;
}

export interface CourseOutline {
  id: string;
  slug: string;
  title: string;
  summary: string;
  platform: Platform;
  difficulty: Difficulty;
  isPremium: boolean;
  modules: { title: string; lessons: OutlineLesson[] }[];
}

export interface SkillProgress {
  code: string;
  name: string;
  platform: Platform;
  totalLessons: number;
  completedLessons: number;
}

export interface NextLesson {
  pathSlug: string;
  pathTitle: string;
  courseSlug: string;
  lessonSlug: string;
  lessonTitle: string;
}

export abstract class AcademyRepository {
  /** Compétences travaillées par les leçons des parcours suivis (toutes si aucun parcours). */
  abstract skillProgress(userId: string): Promise<SkillProgress[]>;
  /** Pour chaque parcours en cours : la prochaine leçon à valider. */
  abstract nextLessons(userId: string): Promise<NextLesson[]>;
  abstract listPaths(): Promise<LearningPathSummary[]>;
  abstract findPath(slug: string): Promise<PathRecord | null>;
  abstract findCourseOutline(by: { slug: string } | { lessonId: string }): Promise<CourseOutline | null>;
  abstract findLessonContent(lessonId: string): Promise<{ contentMd: string; objectives: string[] } | null>;
  abstract completedLessonIds(userId: string, lessonIds: string[]): Promise<Set<string>>;
  abstract enrollmentsOf(userId: string): Promise<EnrollmentDto[]>;
  /** Idempotent. Recalcule la progression (des leçons ont pu être validées avant l'inscription). */
  abstract enroll(userId: string, pathId: string): Promise<void>;
  /**
   * Enregistre la validation, recalcule la progression des parcours de l'utilisateur et publie
   * learning.lesson.completed.v1 dans la même transaction. Sans effet si déjà validée.
   */
  abstract recordCompletion(userId: string, lessonId: string, courseId: string): Promise<{ alreadyCompleted: boolean }>;

  /** Référentiel de compétences, avec leurs prérequis et le nombre de leçons publiées qui les enseignent. */
  abstract skillGraph(): Promise<SkillNodeDto[]>;
  abstract skillEdges(): Promise<SkillEdge[]>;
  /** Compétences enseignées par chaque cours publié. */
  abstract courseSkills(): Promise<CourseSkills[]>;
  /** Cours dont l'utilisateur a validé toutes les leçons. */
  abstract completedCourses(userId: string, courseIds: string[]): Promise<Set<string>>;
  /** Remplace les prérequis d'une compétence et l'inscrit au journal d'audit (même transaction). */
  abstract setSkillPrerequisites(code: string, requires: string[], actorId: string): Promise<void>;
}

export const flattenLessons = (outline: CourseOutline): OutlineLesson[] => outline.modules.flatMap((m) => m.lessons);
