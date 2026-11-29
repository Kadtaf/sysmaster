import { DIFFICULTIES, PLACEMENT_MASTERY, type Difficulty } from '@sysmaster/contracts';
import type { KeyedQuestion } from './scoring';
import { score } from './scoring';

/**
 * Test de positionnement. Pur : aucune base. Un niveau est acquis quand au moins 60 % de ses
 * questions sont justes, et seulement si tous les niveaux plus faciles le sont aussi : réussir les
 * questions avancées par chance sans maîtriser les bases ne fait pas sauter les bases.
 */
export interface LevelScore { level: Difficulty; correct: number; total: number }

const rank = (d: Difficulty) => DIFFICULTIES.indexOf(d);

export function scorePlacement(questions: (KeyedQuestion & { difficulty: Difficulty })[], given: Record<string, string[]>): LevelScore[] {
  const results = new Map(score(questions, given, 0).results.map((r) => [r.questionId, r.correct]));
  return DIFFICULTIES.flatMap((level) => {
    const qs = questions.filter((q) => q.difficulty === level);
    return qs.length ? [{ level, total: qs.length, correct: qs.filter((q) => results.get(q.id)).length }] : [];
  });
}

export function estimateLevel(byLevel: LevelScore[]): Difficulty | null {
  let level: Difficulty | null = null;
  for (const s of [...byLevel].sort((a, b) => rank(a.level) - rank(b.level))) {
    if (s.correct / s.total < PLACEMENT_MASTERY) break;
    level = s.level;
  }
  return level;
}

/** Niveau à travailler : celui qui suit le niveau acquis (le plus haut reste le plus haut). */
export function targetLevel(level: Difficulty | null): Difficulty {
  if (level === null) return 'beginner';
  return DIFFICULTIES[Math.min(rank(level) + 1, DIFFICULTIES.length - 1)];
}

/** Du plus proche du niveau visé au plus éloigné ; à distance égale, le plus difficile d'abord (on ne recule pas). */
export function closestTo<T extends { difficulty: Difficulty }>(items: T[], target: Difficulty): T[] {
  const d = (x: T) => Math.abs(rank(x.difficulty) - rank(target));
  return [...items].sort((a, b) => d(a) - d(b) || rank(b.difficulty) - rank(a.difficulty));
}

/** Un cours est déjà acquis quand son niveau ne dépasse pas le niveau atteint au test. */
export function mastered(course: Difficulty, level: Difficulty | null): boolean {
  return level !== null && rank(course) <= rank(level);
}
