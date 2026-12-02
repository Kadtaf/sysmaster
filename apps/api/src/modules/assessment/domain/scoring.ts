import type { QuizQuestionType } from '@sysmaster/contracts';

/**
 * Correction d'un quiz d'entraînement. Pur : aucune base, aucun framework.
 * - Choix multiples : juste seulement si l'ensemble coché est exactement le bon (cocher une mauvaise
 *   réponse « en plus » révèle une confusion qu'il faut corriger).
 * - Ordre : la suite exacte. Observer avant d'agir est justement ce que l'exercice vérifie.
 * - Commande : la saisie, normalisée, doit correspondre à l'une des formes acceptées. Elle n'est
 *   jamais exécutée : c'est une comparaison de texte.
 */
export interface KeyedQuestion {
  id: string;
  /** Absent pour les anciennes questions : choix. */
  type?: QuizQuestionType;
  /** Plateforme de la question : Windows ignore la casse des commandes, Linux non. */
  platform?: string | null;
  answer: string[];
  explanation: string;
}

/** Espaces superflus, « sudo » en tête et « ; » final ignorés : ils ne changent pas ce que la commande fait. */
export function normalizeCommand(input: string, ignoreCase: boolean): string {
  let s = input.trim().replace(/\s+/g, ' ').replace(/\s*;$/, '');
  // « sudo » seul : avec des options (-u postgres…), il fait partie de la réponse.
  if (!/^sudo -/.test(s)) s = s.replace(/^sudo /, '');
  return ignoreCase ? s.toLowerCase() : s;
}

function isCorrect(q: KeyedQuestion, given: string[]): boolean {
  switch (q.type) {
    case 'ordering':
      return given.length === q.answer.length && given.every((x, i) => x === q.answer[i]);
    case 'command': {
      const ignoreCase = q.platform === 'windows';
      const typed = normalizeCommand(given[0] ?? '', ignoreCase);
      return typed !== '' && q.answer.some((a) => normalizeCommand(a, ignoreCase) === typed);
    }
    default: {
      const g = [...new Set(given)].sort();
      const a = [...q.answer].sort();
      return g.length === a.length && g.every((x, i) => x === a[i]);
    }
  }
}

export function score(questions: KeyedQuestion[], given: Record<string, string[]>, passScore: number) {
  const results = questions.map((q) => {
    const raw = given[q.id] ?? [];
    // L'ordre donné compte pour « ordering » et la saisie est unique pour « command » : on ne trie que les choix.
    const g = q.type === 'ordering' ? raw : q.type === 'command' ? raw.slice(0, 1) : [...new Set(raw)].sort();
    const a = q.type === 'ordering' || q.type === 'command' ? q.answer : [...q.answer].sort();
    return { questionId: q.id, correct: isCorrect(q, raw), given: g, answer: a, explanation: q.explanation };
  });
  const correctCount = results.filter((r) => r.correct).length;
  const total = questions.length;
  const value = total ? Math.round((100 * correctCount) / total) : 0;
  return { score: value, passed: value >= passScore, correctCount, total, results };
}
