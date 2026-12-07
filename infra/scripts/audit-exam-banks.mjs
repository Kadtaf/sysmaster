#!/usr/bin/env node
// Audit des banques d'examen (db/content/exam-banks) : défauts de rédaction qu'une personne qui ne
// connaît pas le sujet pourrait exploiter, et équilibre des banques. Complète les contrôles de
// structure de build-exam-seed.mjs ; ne remplace pas la relecture humaine du fond.
// Usage : node infra/scripts/audit-exam-banks.mjs [--report fichier.md] [--strict]
//   --strict : échoue s'il reste un défaut bloquant (utilisé par la CI).
import { writeFileSync } from 'node:fs';
import { banks, exams } from '../../db/content/exam-banks.mjs';

const LETTERS = ['a', 'b', 'c', 'd'];
const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'expert'];

/** Seuils. */
export const LIMITS = {
  // Part maximale, dans une banque, des questions à une réponse où la bonne proposition est la plus
  // longue (ou la plus courte). Au hasard : 25 %. Au-delà de la moitié, « prendre la plus longue »
  // devient une stratégie gagnante sans rien savoir.
  lengthCue: 0.5,
  lengthMinQuestions: 8, // en dessous, la proportion ne veut rien dire
  shortChoices: 12, // propositions toutes plus courtes que cela (commandes, sigles) : longueur sans signification
  nearDuplicate: 0.6, // similarité de Jaccard des mots de deux énoncés
  answerShareMin: 0.15, // part minimale de chaque lettre parmi les bonnes réponses (après mélange)
  poolRatio: 1.5, // banque / questions servies : en dessous, deux passages se ressemblent trop
};

const ABSOLUTES = /\b(toujours|jamais|aucun(e)?|tous|toutes|tout|uniquement|seulement|forcément|systématiquement|automatiquement|définitivement)\b/i;
// Propositions qui ne peuvent tromper personne : à remplacer par une erreur plausible.
const NON_ANSWERS = [
  /^il n'y a aucune différence\.?$/i,
  /^ce sont (deux|des) synonymes\.?$/i,
  /^aucune (de ces réponses|importance)\.?$/i,
  /^toutes les réponses( ci-dessus)?\.?$/i,
  /^rien\.?$/i,
  /seulement la nuit|uniquement le week-end|\bau hasard\s*$|\bpar chance\b/i,
];

const words = (s) =>
  new Set(
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9_./:-]+/)
      .filter((w) => w.length > 3),
  );
const jaccard = (a, b) => {
  const inter = [...a].filter((w) => b.has(w)).length;
  return inter / (a.size + b.size - inter || 1);
};
const norm = (s) => s.replace(/[’]/g, "'").trim();

/** Mêmes permutation et lettres que build-exam-seed.mjs : la position servie de chaque bonne réponse. */
import { createHash } from 'node:crypto';
function permutation(key, n) {
  const bytes = createHash('sha256').update(`ordre:${key}`).digest();
  const p = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = bytes[i] % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

export function audit(allBanks = banks, allExams = exams) {
  /** @type {{severity: 'bloquant'|'à revoir', platform: string, key: string, rule: string, detail: string}[]} */
  const findings = [];
  const add = (severity, platform, key, rule, detail) => findings.push({ severity, platform, key, rule, detail });
  const all = Object.entries(allBanks).flatMap(([platform, qs]) => qs.map((q) => ({ platform, q })));
  const served = Object.fromEntries(LETTERS.map((l) => [l, 0]));
  /** @type {Record<string, number[]>} */
  const ranks = {};

  for (const { platform, q } of all) {
    const right = q.answer.map((l) => q.choices[LETTERS.indexOf(l)]);
    const wrong = q.choices.filter((_, i) => !q.answer.includes(LETTERS[i]));
    const perm = permutation(q.key, 4);
    for (const l of q.answer) served[LETTERS[perm.indexOf(LETTERS.indexOf(l))]]++;

    // 1. Rang de longueur de la bonne réponse (0 : la plus courte … 3 : la plus longue), cumulé par banque.
    if (q.type === 'single' && q.choices.some((c) => c.length >= LIMITS.shortChoices)) {
      const r = right[0].length;
      const rank = wrong.filter((c) => c.length < r).length;
      const ties = wrong.filter((c) => c.length === r).length;
      (ranks[platform] ??= [0, 0, 0, 0])[ties ? 1 : rank]++;
    }
    // 2. Propositions qui ne trompent personne.
    for (const c of wrong) {
      if (NON_ANSWERS.some((re) => re.test(norm(c)))) add('bloquant', platform, q.key, 'proposition creuse', `« ${c} »`);
    }
    // 3. Mots absolus seulement dans les fausses : la règle « jamais/toujours = faux » suffit à répondre.
    const absWrong = wrong.filter((c) => ABSOLUTES.test(c)).length;
    const absRight = right.filter((c) => ABSOLUTES.test(c)).length;
    if (q.type === 'single' && absWrong === wrong.length && absRight === 0) {
      add('à revoir', platform, q.key, 'mots absolus', 'toutes les fausses propositions, et elles seules, contiennent un mot absolu');
    }
    // 4. L'explication doit justifier la bonne réponse et écarter au moins une fausse (P-1).
    if (q.explanation.length < 120) add('à revoir', platform, q.key, 'explication courte', `${q.explanation.length} caractères`);
    // 5. Proposition identique à l'énoncé à la casse près, ou présente dans l'énoncé (la réponse est dans la question).
    for (const c of right) {
      if (c.length > 12 && norm(q.prompt).toLowerCase().includes(norm(c).toLowerCase())) {
        add('bloquant', platform, q.key, 'réponse dans l’énoncé', `« ${c} »`);
      }
    }
  }

  // La longueur ne doit pas trahir la bonne réponse : ni la plus longue, ni la plus courte trop souvent.
  for (const [platform, r] of Object.entries(ranks)) {
    const n = r.reduce((a, b) => a + b, 0);
    if (n < LIMITS.lengthMinQuestions) continue;
    for (const [i, label] of [[3, 'la plus longue'], [0, 'la plus courte']]) {
      if (r[i] / n > LIMITS.lengthCue) {
        add('bloquant', platform, '*', 'indice de longueur', `la bonne réponse est ${label} dans ${r[i]} questions sur ${n}`);
      }
    }
  }

  // 6. Énoncés quasi identiques (dans une banque ou entre banques d'un même examen).
  for (let i = 0; i < all.length; i++) {
    const wi = words(all[i].q.prompt);
    for (let j = i + 1; j < all.length; j++) {
      const s = jaccard(wi, words(all[j].q.prompt));
      if (s >= LIMITS.nearDuplicate) {
        add('à revoir', all[i].platform, all[i].q.key, 'quasi-doublon', `${Math.round(s * 100)} % des mots de ${all[j].platform}/${all[j].q.key}`);
      }
    }
  }

  // 7. Équilibre des banques : niveaux disponibles pour chaque examen, types de question.
  const stats = Object.entries(allExams).map(([code, e]) => {
    const pool = all.filter(({ platform, q }) => e.platforms.includes(platform) && (!e.difficulties.length || e.difficulties.includes(q.difficulty)));
    const byLevel = Object.fromEntries(DIFFICULTIES.map((d) => [d, pool.filter(({ q }) => q.difficulty === d).length]));
    const multiple = pool.filter(({ q }) => q.type === 'multiple').length;
    const ratio = pool.length / e.questionCount;
    if (ratio < LIMITS.poolRatio) add('à revoir', e.platforms.join('+'), code, 'banque juste', `${pool.length} questions pour un examen de ${e.questionCount} : deux passages se ressemblent beaucoup`);
    return { code, questionCount: e.questionCount, pool: pool.length, byLevel, multiple };
  });
  const totalAnswers = Object.values(served).reduce((a, b) => a + b, 0);
  for (const l of LETTERS) {
    if (served[l] / totalAnswers < LIMITS.answerShareMin) add('à revoir', '*', l, 'position', `la lettre ${l} n'est la bonne réponse que ${served[l]} fois sur ${totalAnswers}`);
  }
  return { findings, stats, served, ranks, total: all.length };
}

function markdown({ findings, stats, served, ranks, total }) {
  const blocking = findings.filter((f) => f.severity === 'bloquant');
  const review = findings.filter((f) => f.severity !== 'bloquant');
  const table = (fs) => ['| Banque | Question | Règle | Détail |', '|---|---|---|---|', ...fs.map((f) => `| ${f.platform} | \`${f.key}\` | ${f.rule} | ${f.detail.replace(/\|/g, '\\|')} |`)];
  return [
    '# Audit des banques d’examen',
    '',
    `Généré par \`node infra/scripts/audit-exam-banks.mjs --report …\` : ${total} questions, ${blocking.length} défaut(s) bloquant(s), ${review.length} point(s) à revoir.`,
    '',
    '## Banques par examen',
    '',
    '| Examen | Questions servies | Banque | Débutant | Intermédiaire | Avancé | Expert | À plusieurs réponses |',
    '|---|---|---|---|---|---|---|---|',
    ...stats.map((s) => `| ${s.code} | ${s.questionCount} | ${s.pool} | ${s.byLevel.beginner} | ${s.byLevel.intermediate} | ${s.byLevel.advanced} | ${s.byLevel.expert} | ${s.multiple} |`),
    '',
    `Position des bonnes réponses après mélange : ${LETTERS.map((l) => `${l} ${served[l]}`).join(', ')}.`,
    '',
    '## Longueur de la bonne réponse (questions à une réponse)',
    '',
    'Rang de la bonne proposition parmi les quatre, de la plus courte à la plus longue. Au hasard, chaque rang reçoit un quart des questions ; une banque où « choisir la plus longue » réussit plus d’une fois sur deux est bloquante.',
    '',
    '| Banque | Plus courte | 2ᵉ | 3ᵉ | Plus longue |',
    '|---|---|---|---|---|',
    ...Object.entries(ranks).map(([p, r]) => `| ${p} | ${r.join(' | ')} |`),
    '',
    '## Défauts bloquants',
    '',
    ...(blocking.length ? table(blocking) : ['Aucun.']),
    '',
    '## À revoir',
    '',
    ...(review.length ? table(review) : ['Aucun.']),
    '',
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = audit();
  const md = markdown(result);
  const i = process.argv.indexOf('--report');
  if (i > 0) writeFileSync(process.argv[i + 1], md);
  const blocking = result.findings.filter((f) => f.severity === 'bloquant');
  console.log(i > 0 ? `✓ rapport écrit : ${process.argv[i + 1]}` : md);
  console.log(`${result.total} questions ; ${blocking.length} bloquant(s), ${result.findings.length - blocking.length} à revoir.`);
  if (process.argv.includes('--strict') && blocking.length) process.exit(1);
}
