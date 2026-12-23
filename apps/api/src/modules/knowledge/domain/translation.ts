import type { CommandDetail, CommandTranslationInfo } from '@sysmaster/contracts';

/**
 * Traduction d'une fiche (kb.command_translations.content). Seuls les textes sont traduits : la
 * commande, le code des exemples, les niveaux de risque et les sources restent ceux de la fiche
 * française, qui fait foi.
 */
export interface CommandTranslationContent {
  summary: string;
  history?: string | null;
  internals?: string | null;
  syntax?: string;
  why?: string;
  whenToUse?: string;
  context?: string | null;
  bestPractices?: string[];
  /** error : seulement si le libellé français n'est pas un message réel du système. */
  commonErrors?: { error?: string; cause: string; fix: string }[];
  risks?: string[];
  /** Texte de l'option, ou [option traduite, texte] quand l'option contient des mots (« -u utilisateur »). */
  parameters?: (string | [string, string])[];
  examples?: { title: string; explanation: string }[];
  alternatives?: Record<string, string>;
}

type Translatable = Omit<CommandDetail, 'maskedUntilRisksRead' | 'copyAllowed' | 'translation'>;

/**
 * Applique la traduction à la fiche française. Une liste dont la longueur ne correspond plus
 * (fiche française modifiée depuis la traduction) reste en français : mieux vaut une partie en
 * français qu'un risque ou une option attribués à la mauvaise ligne.
 */
export function applyTranslation<T extends Translatable>(fr: T, tr: CommandTranslationContent): T {
  const same = <A, B>(a: A[], b: B[] | undefined): b is B[] => Array.isArray(b) && b.length === a.length;
  const text = (frValue: string | null, en: string | null | undefined) => (frValue == null ? frValue : en || frValue);
  return {
    ...fr,
    summary: tr.summary || fr.summary,
    history: text(fr.history, tr.history),
    internals: text(fr.internals, tr.internals),
    syntax: tr.syntax || fr.syntax,
    why: tr.why || fr.why,
    whenToUse: tr.whenToUse || fr.whenToUse,
    context: text(fr.context, tr.context),
    bestPractices: same(fr.bestPractices, tr.bestPractices) ? tr.bestPractices : fr.bestPractices,
    commonErrors: same(fr.commonErrors, tr.commonErrors)
      ? fr.commonErrors.map((e, i) => ({ error: tr.commonErrors![i].error || e.error, cause: tr.commonErrors![i].cause, fix: tr.commonErrors![i].fix }))
      : fr.commonErrors,
    risks: same(fr.risks, tr.risks) ? fr.risks.map((r, i) => ({ ...r, text: tr.risks![i] })) : fr.risks,
    parameters: same(fr.parameters, tr.parameters)
      ? fr.parameters.map((p, i) => {
          const t = tr.parameters![i];
          return Array.isArray(t) ? { ...p, flag: t[0], description: t[1] } : { ...p, description: t };
        })
      : fr.parameters,
    examples: same(fr.examples, tr.examples) ? fr.examples.map((e, i) => ({ ...e, title: tr.examples![i].title, explanation: tr.examples![i].explanation })) : fr.examples,
    alternatives: fr.alternatives.map((a) => ({ ...a, note: tr.alternatives?.[a.slug] || a.note })),
  };
}

/** La fiche française a-t-elle changé depuis la traduction ? */
export function translationInfo(reviewed: boolean, sourceUpdatedAt: Date, frUpdatedAt: Date): CommandTranslationInfo {
  return { locale: 'en', reviewed, outdated: frUpdatedAt.getTime() > sourceUpdatedAt.getTime() };
}
