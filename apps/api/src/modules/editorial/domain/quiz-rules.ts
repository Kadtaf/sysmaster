import type { ContentIssue, QuizContent } from '@sysmaster/contracts';

export interface QuizContext {
  /** Fiches publiées (identifiants d'URL). */
  knownCommands: ReadonlySet<string>;
}

/**
 * Règles de publication d'un quiz. Une question n'apprend quelque chose que si sa correction
 * explique pourquoi : l'explication est donc obligatoire, comme le « pourquoi » d'une fiche.
 */
export function quizIssues(c: QuizContent, ctx: QuizContext): ContentIssue[] {
  const issues: ContentIssue[] = [];
  if (!c.slug) issues.push({ field: 'slug', message: 'Identifiant d’URL du quiz manquant (ex. « quiz-linux-df »).' });
  if (!c.title.trim()) issues.push({ field: 'title', message: 'Titre du quiz manquant.' });
  if (c.commandSlug && !ctx.knownCommands.has(c.commandSlug)) {
    issues.push({ field: 'commandSlug', message: `La fiche « ${c.commandSlug} » n’est pas publiée.` });
  }
  if (c.questions.length === 0) issues.push({ field: 'questions', message: 'Le quiz ne contient aucune question.' });
  c.questions.forEach((q, i) => {
    const f = `questions.${i}`;
    const n = `Question ${i + 1}`;
    const add = (message: string) => issues.push({ field: f, message: `${n} : ${message}` });
    if (q.type === 'command') commandIssues(q.answer, q.choices.length, add);
    else choiceIssues(q.type, q.choices.map((ch) => ch.id), q.answer, add);
    if (!q.explanation.trim()) add('expliquez pourquoi la bonne réponse est juste.');
  });
  return issues;
}

function choiceIssues(type: 'single' | 'multiple' | 'ordering', ids: string[], answer: string[], add: (m: string) => void) {
  if (new Set(ids).size !== ids.length) add('deux choix ont la même lettre.');
  if (answer.some((a) => !ids.includes(a))) add('une bonne réponse ne correspond à aucun choix.');
  if (type === 'ordering') {
    // Remettre dans l'ordre : chaque étape exactement une fois. À trois étapes au moins, le hasard réussit rarement.
    if (ids.length < 3) add('au moins trois étapes à remettre dans l’ordre.');
    if (answer.length !== ids.length || new Set(answer).size !== ids.length) add('l’ordre attendu doit reprendre chaque étape une fois.');
    return;
  }
  if (ids.length < 2) add('au moins deux choix.');
  if (answer.length === 0) add('aucune bonne réponse cochée.');
  if (type === 'single' && answer.length > 1) add('une seule bonne réponse pour une question à choix unique.');
  if (ids.length > 0 && new Set(answer).size >= ids.length) add('tous les choix sont justes, la question ne vérifie rien.');
}

function commandIssues(accepted: string[], choiceCount: number, add: (m: string) => void) {
  if (choiceCount > 0) add('une question « écrire la commande » ne propose pas de choix.');
  if (accepted.length === 0 || accepted.some((a) => !a.trim())) add('indiquez au moins une forme de commande acceptée.');
  // Une ligne : la réponse se compare à ce que l'apprenant tape, jamais à un script.
  if (accepted.some((a) => /[\r\n]/.test(a))) add('une commande acceptée tient sur une seule ligne.');
}
