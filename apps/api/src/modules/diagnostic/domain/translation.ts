import type { KnowledgeSnapshot } from './model';

/** Traduction d'une cause (diagnostic.cause_translations.content). */
export interface CauseTranslationContent {
  label: string;
  explanation: string;
  /** Même ordre et même nombre d'étapes que la cause française. */
  actionPlan: { step: string; why: string }[];
  /** Justification de chaque règle, par code de symptôme. */
  rules: Record<string, string>;
  /** Nom traduit de chaque indice, par nom français. */
  evidence: Record<string, string>;
}

export interface SymptomTranslation {
  label: string;
  synonyms: string[];
}

/**
 * Applique les traductions à une base de connaissances française. Seuls les textes changent :
 * codes, probabilités, risques, commandes et motifs restent ceux de la version française.
 * Un plan d'action traduit qui n'a pas le même nombre d'étapes est ignoré (le plan français
 * reste servi), et les synonymes anglais s'ajoutent aux synonymes français.
 */
export function translateKnowledge(
  kb: KnowledgeSnapshot,
  causes: ReadonlyMap<string, CauseTranslationContent>,
  symptoms: ReadonlyMap<string, SymptomTranslation>,
): KnowledgeSnapshot {
  return {
    symptoms: kb.symptoms.map((s) => {
      const t = symptoms.get(s.code);
      return t ? { ...s, label: t.label, synonyms: [...t.synonyms, ...s.synonyms] } : s;
    }),
    causes: kb.causes.map((c) => {
      const t = causes.get(c.code);
      if (!t) return c;
      const plan = t.actionPlan?.length === c.actionPlan.length;
      return {
        ...c,
        label: t.label,
        explanation: t.explanation,
        actionPlan: plan ? c.actionPlan.map((step, i) => ({ ...step, step: t.actionPlan[i].step, why: t.actionPlan[i].why })) : c.actionPlan,
      };
    }),
    rules: kb.rules.map((r) => {
      const rationale = causes.get(r.causeCode)?.rules?.[r.symptomCode];
      return rationale ? { ...r, rationale } : r;
    }),
    evidencePatterns: kb.evidencePatterns.map((p) => {
      const name = causes.get(p.causeCode)?.evidence?.[p.name];
      return name ? { ...p, name } : p;
    }),
  };
}
