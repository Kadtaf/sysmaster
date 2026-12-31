// Écriture courte des questions de quiz de la formation. La ou les bonnes réponses s'écrivent en
// premier ; l'ordre affiché est mélangé ici, toujours de la même façon pour un même énoncé.
import { createHash } from 'node:crypto';

const LETTERS = 'abcdef';
const base = (difficulty, promptMd, explanation) => ({ promptMd, explanation, difficulty, generatedByAi: true });

function shuffled(prompt, texts, right) {
  const key = (i) => createHash('sha256').update(`${prompt}|${i}`).digest('hex');
  const order = texts.map((_, i) => i).sort((a, b) => (key(a) < key(b) ? -1 : 1));
  return {
    choices: order.map((i, pos) => ({ id: LETTERS[pos], text: texts[i] })),
    answer: order.flatMap((i, pos) => (right.includes(i) ? [LETTERS[pos]] : [])),
  };
}

/** Choix unique : la première proposition est la bonne. */
export const un = (difficulty, prompt, texts, explanation) => ({ type: 'single', ...base(difficulty, prompt, explanation), ...shuffled(prompt, texts, [0]) });
/** Choix multiple : `right` donne les positions des bonnes propositions. */
export const plusieurs = (difficulty, prompt, texts, right, explanation) => ({ type: 'multiple', ...base(difficulty, prompt, explanation), ...shuffled(prompt, texts, right) });
/** Étapes, écrites dans le bon ordre (l'écran les mélange). */
export const ordre = (difficulty, prompt, texts, explanation) => {
  const choices = texts.map((text, i) => ({ id: LETTERS[i], text }));
  return { type: 'ordering', ...base(difficulty, prompt, explanation), choices, answer: choices.map((c) => c.id) };
};
/** Commande à écrire : formes acceptées. */
export const taper = (difficulty, prompt, accepted, explanation) => ({ type: 'command', ...base(difficulty, prompt, explanation), choices: [], answer: accepted });

export const quiz = (slug, title, platform, questions) => ({ slug, title: `Quiz : ${title}`, platform, commandSlug: null, practiceOnly: true, questions });
