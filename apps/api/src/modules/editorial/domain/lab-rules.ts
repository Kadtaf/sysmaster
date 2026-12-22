import type { ContentIssue, LabContent } from '@sysmaster/contracts';
import type { RehearsalReport } from '../../labs/domain/container';
import { evaluate, specIssues } from '../../labs/domain/lab';
import { isDir, parentOf, type MachineState } from '../../labs/domain/machine';
import { run } from '../../labs/domain/shell';

export interface WalkthroughStep {
  command: string;
  output: string;
  exitCode: number;
}

/** Rejoue la démarche de référence sur la machine de départ. */
export function replay(c: LabContent): { steps: WalkthroughStep[]; state: MachineState } {
  let state = c.machine as MachineState;
  const steps: WalkthroughStep[] = [];
  for (const command of c.walkthrough) {
    const r = run(state, command);
    state = r.state;
    steps.push({ command, output: r.output, exitCode: r.exitCode });
  }
  return { steps, state };
}

/**
 * Règles de publication d'un lab simulé. Un lab enseigne s'il part d'une vraie panne, se résout
 * par une démarche que l'on sait rejouer, et explique la cause une fois réussi.
 */
export function labIssues(c: LabContent): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const push = (field: string, message: string) => issues.push({ field, message });
  if (!c.slug) push('slug', 'Identifiant d’URL du lab manquant (ex. « linux-disque-plein »).');
  if (!c.title.trim()) push('title', 'Titre du lab manquant.');
  if (!c.briefMd.trim()) push('briefMd', 'Énoncé manquant : décrivez la situation comme un ticket d’incident.');
  if (c.objectives.length === 0) push('objectives', 'Au moins un objectif d’apprentissage.');
  if (c.hints.length === 0) push('hints', 'Au moins un indice, du plus général au plus précis.');
  if (c.solutionMd.trim().length < 80) push('solutionMd', 'Solution trop courte : expliquez la cause, la démarche et comment éviter que ça revienne.');
  if (c.runtime === 'container') return [...issues, ...containerIssues(c)];

  const m = c.machine as MachineState;
  if (!isDir(m, m.cwd)) push('machine', `Le répertoire de départ ${m.cwd} n’existe pas dans la machine.`);
  for (const path of Object.keys(m.files)) {
    if (!isDir(m, parentOf(path))) push('machine', `Le fichier ${path} est dans un répertoire absent de « dirs » (${parentOf(path)}).`);
  }
  for (const [name, s] of Object.entries(m.services)) {
    if (s.active === 'active' && !s.pid) push('machine', `Le service ${name} est actif mais sans pid.`);
  }
  for (const message of specIssues({ machine: m, validators: c.validators })) push('validators', message);

  if (c.walkthrough.length === 0) {
    push('walkthrough', 'Démarche de référence manquante : listez les commandes qui réparent la machine.');
  } else if (!issues.some((i) => i.field === 'machine')) {
    const { steps, state } = replay(c);
    steps.forEach((s, i) => {
      if (s.exitCode === 127) push('walkthrough', `Étape ${i + 1} (« ${s.command} ») : commande non simulée.`);
    });
    const failing = evaluate(state, c.validators).filter((v) => !v.passed);
    if (failing.length) {
      const list = failing.map((f) => `« ${f.description} »`).join(', ');
      push('walkthrough', `La démarche de référence ne répare pas la machine : ${list} échoue encore.`);
    }
  }
  return issues;
}

/**
 * Règles d'un lab sur machine réelle, vérifiables sans machine. La répétition sur une vraie machine
 * (rehearsalIssues) vient ensuite, à la soumission.
 */
export function containerIssues(c: LabContent): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const push = (field: string, message: string) => issues.push({ field, message });
  const m = c.container;
  if (!m) return [{ field: 'container', message: 'Machine réelle : choisissez l’image et écrivez les scripts de panne et de vérification.' }];
  if (m.setup.length === 0) push('container', 'Au moins un script de mise en panne : sans lui, la machine démarre saine.');
  m.setup.forEach((s, i) => {
    if (!s.name.trim()) push('container', `Script de panne ${i + 1} : donnez-lui un nom (ce qu'il casse).`);
    if (!s.script.trim()) push('container', `Script de panne ${i + 1} vide.`);
  });
  if (m.checks.length === 0) push('container', 'Au moins une vérification : un script qui sort avec 0 quand l’objectif est atteint.');
  m.checks.forEach((v, i) => {
    if (!v.description.trim()) push('container', `Vérification ${i + 1} : décrivez ce qu’elle contrôle (montré à l’apprenant).`);
    if (!v.script.trim()) push('container', `Vérification ${i + 1} : script vide.`);
  });
  if (c.walkthrough.length === 0) push('walkthrough', 'Démarche de référence manquante : listez les commandes qui réparent la machine.');
  c.walkthrough.forEach((line, i) => {
    if (!line.trim()) push('walkthrough', `Étape ${i + 1} vide.`);
  });
  return issues;
}

const excerpt = (out: string) => {
  const t = out.trim().split('\n').slice(-3).join(' ⏎ ');
  return t.length > 200 ? `…${t.slice(-200)}` : t;
};

/** Ce que la répétition sur une vraie machine a montré : même exigences que le rejeu sur le simulateur. */
export function rehearsalIssues(r: RehearsalReport): ContentIssue[] {
  const issues: ContentIssue[] = [];
  if (r.atStart.length && r.atStart.every((v) => v.passed)) {
    issues.push({ field: 'container', message: 'La machine passe déjà toutes les vérifications au départ : les scripts de panne ne cassent rien que les vérifications voient.' });
  }
  r.steps.forEach((s, i) => {
    if (s.exitCode === 127) issues.push({ field: 'walkthrough', message: `Étape ${i + 1} (« ${s.command} ») : commande absente de l’image. ${excerpt(s.output)}` });
  });
  const failing = r.afterFix.filter((v) => !v.passed);
  if (failing.length) {
    const failed = r.steps.map((s, i) => ({ s, i })).filter(({ s }) => s.exitCode !== 0 && s.exitCode !== 127);
    const detail = failed.length ? ` Étapes en erreur : ${failed.map(({ s, i }) => `${i + 1} (code ${s.exitCode} : ${excerpt(s.output)})`).join(' ; ')}.` : '';
    const list = failing.map((f) => `« ${f.description} »`).join(', ');
    issues.push({ field: 'walkthrough', message: `Sur une vraie machine, la démarche de référence ne répare pas tout : ${list} échoue encore.${detail}` });
  }
  return issues;
}
