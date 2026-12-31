import type { QuizContent, QuizQuestion } from '@sysmaster/contracts';
import { quizIssues } from './quiz-rules';

const question = (over: Partial<QuizQuestion> = {}): QuizQuestion => ({
  type: 'single', promptMd: 'Pourquoi lancer df avant de supprimer ?', choices: [{ id: 'a', text: 'Mesurer' }, { id: 'b', text: 'Effacer' }],
  answer: ['a'], explanation: 'On mesure avant d’agir.', difficulty: 'beginner', generatedByAi: true, ...over,
});
const quiz = (questions: QuizQuestion[], over: Partial<QuizContent> = {}): QuizContent => ({
  slug: 'quiz-linux-df', title: 'Quiz : df', platform: 'linux', commandSlug: 'linux-df', practiceOnly: false, questions, ...over,
});
const ctx = { knownCommands: new Set(['linux-df']) };
const messages = (c: QuizContent) => quizIssues(c, ctx).map((i) => i.message);

describe('règles de publication d’un quiz', () => {
  it('accepte un quiz complet', () => {
    expect(quizIssues(quiz([question()]), ctx)).toEqual([]);
  });

  it('exige au moins une question et une fiche publiée', () => {
    expect(messages(quiz([], { commandSlug: 'inconnue' }))).toEqual([
      'La fiche « inconnue » n’est pas publiée.',
      'Le quiz ne contient aucune question.',
    ]);
  });

  it('refuse les questions qui ne vérifient rien ou n’expliquent rien', () => {
    expect(messages(quiz([question({ answer: ['a', 'b'] })]))).toEqual([
      'Question 1 : une seule bonne réponse pour une question à choix unique.',
      'Question 1 : tous les choix sont justes, la question ne vérifie rien.',
    ]);
    expect(messages(quiz([question({ explanation: ' ' })]))).toEqual(['Question 1 : expliquez pourquoi la bonne réponse est juste.']);
    expect(messages(quiz([question({ answer: ['c'] })]))).toEqual(['Question 1 : une bonne réponse ne correspond à aucun choix.']);
    expect(messages(quiz([question({ answer: [] })]))).toEqual(['Question 1 : aucune bonne réponse cochée.']);
    expect(messages(quiz([question({ choices: [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }] })]))).toContain('Question 1 : deux choix ont la même lettre.');
  });

  it('exercice « remettre dans l’ordre » : chaque étape une fois, trois au moins', () => {
    const steps = [{ id: 'a', text: 'Observer avec df' }, { id: 'b', text: 'Chercher avec du' }, { id: 'c', text: 'Supprimer' }];
    expect(messages(quiz([question({ type: 'ordering', choices: steps, answer: ['a', 'b', 'c'] })]))).toEqual([]);
    expect(messages(quiz([question({ type: 'ordering', choices: steps, answer: ['a', 'a', 'c'] })]))).toEqual([
      'Question 1 : l’ordre attendu doit reprendre chaque étape une fois.',
    ]);
    expect(messages(quiz([question({ type: 'ordering', choices: steps.slice(0, 2), answer: ['a', 'b'] })]))).toEqual([
      'Question 1 : au moins trois étapes à remettre dans l’ordre.',
    ]);
  });

  it('exercice « écrire la commande » : sans choix, au moins une forme acceptée, une ligne', () => {
    const cmd = (over: Partial<QuizQuestion>) => question({ type: 'command', choices: [], answer: ['df -h'], ...over });
    expect(messages(quiz([cmd({})]))).toEqual([]);
    expect(messages(quiz([cmd({ answer: [] })]))).toEqual(['Question 1 : indiquez au moins une forme de commande acceptée.']);
    expect(messages(quiz([cmd({ answer: ['df -h\nrm -rf /'] })]))).toEqual(['Question 1 : une commande acceptée tient sur une seule ligne.']);
    expect(messages(quiz([cmd({ choices: [{ id: 'a', text: 'df' }] })]))).toEqual([
      'Question 1 : une question « écrire la commande » ne propose pas de choix.',
    ]);
  });
});
