import type { Difficulty, PlacementResultDto } from '@sysmaster/contracts';
import { fr, type Messages } from '../i18n/fr';

/** Réponses d'un test : un choix pour une question à réponse unique, plusieurs sinon. */
export function toggleAnswer(answers: Record<string, string[]>, questionId: string, choiceId: string, single: boolean): Record<string, string[]> {
  const current = answers[questionId] ?? [];
  const next = single ? [choiceId] : current.includes(choiceId) ? current.filter((c) => c !== choiceId) : [...current, choiceId];
  return { ...answers, [questionId]: next };
}

export function answeredCount(answers: Record<string, string[]>): number {
  return Object.values(answers).filter((a) => a.length > 0).length;
}

const lower = (m: Messages, d: Difficulty) => m.labels.difficulty[d].toLowerCase();

export function levelText(r: Pick<PlacementResultDto, 'level'>, m: Messages = fr): string {
  return r.level ? m.placement.levelAcquired(lower(m, r.level)) : m.placement.basics;
}

export function targetText(r: Pick<PlacementResultDto, 'target'>, m: Messages = fr): string {
  return m.placement.target(lower(m, r.target));
}
