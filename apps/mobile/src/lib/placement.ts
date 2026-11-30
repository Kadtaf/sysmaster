import type { Difficulty, PlacementResultDto } from '@sysmaster/contracts';
import { difficultyLabel } from './labels';

/** Réponses d'un test : un choix pour une question à réponse unique, plusieurs sinon. */
export function toggleAnswer(answers: Record<string, string[]>, questionId: string, choiceId: string, single: boolean): Record<string, string[]> {
  const current = answers[questionId] ?? [];
  const next = single ? [choiceId] : current.includes(choiceId) ? current.filter((c) => c !== choiceId) : [...current, choiceId];
  return { ...answers, [questionId]: next };
}

export function answeredCount(answers: Record<string, string[]>): number {
  return Object.values(answers).filter((a) => a.length > 0).length;
}

const lower = (d: Difficulty) => difficultyLabel[d].toLowerCase();

export function levelText(r: Pick<PlacementResultDto, 'level'>): string {
  return r.level ? `niveau ${lower(r.level)} acquis` : 'on commence par les bases';
}

export function targetText(r: Pick<PlacementResultDto, 'target'>): string {
  return `à travailler : niveau ${lower(r.target)}`;
}
