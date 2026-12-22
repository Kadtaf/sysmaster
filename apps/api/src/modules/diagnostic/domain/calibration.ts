/**
 * Calibration du moteur à partir des retours « cette piste a-t-elle résolu ? ».
 *
 * Ce module ne modifie rien : il compare ce que le moteur croit (a priori, vraisemblances) à ce que
 * les retours montrent, et en tire des propositions chiffrées. Un relecteur décide ensuite s'il en
 * fait une révision de la cause, rejouée sur les cas de référence avant publication.
 *
 * Les retours sont un échantillon biaisé (seules les personnes connectées répondent, et plus souvent
 * quand cela a marché) : d'où des seuils d'échantillon, un lissage de Laplace et des écarts minimaux
 * avant toute proposition. L'absence d'un symptôme dans une session veut seulement dire qu'il n'a
 * pas été signalé : une baisse de vraisemblance est donc un signal plus faible qu'une hausse.
 */
import type { KnowledgeSnapshot } from './model';

/** Un retour, avec ce que le moteur avait proposé et les symptômes retenus. */
export interface FeedbackSample {
  /** Causes proposées, de la plus probable à la moins probable. */
  ranked: string[];
  symptoms: string[];
  resolved: boolean;
  /** La piste qui a résolu (parmi `ranked`), ou null si résolu autrement / non résolu. */
  resolvedCause: string | null;
}

export interface CalibrationSuggestion {
  kind: 'prior' | 'likelihood' | 'new_rule';
  symptomCode: string | null;
  current: number | null;
  suggested: number;
  sample: number;
  reason: string;
}

export interface CauseCalibration {
  code: string;
  label: string;
  prior: number;
  proposedFirst: number;
  confirmed: number;
  confirmedFirst: number;
  rejectedFirst: number;
  suggestions: CalibrationSuggestion[];
}

export interface Calibration {
  feedbackCount: number;
  resolvedCount: number;
  top1Rate: number | null;
  top3Rate: number | null;
  resolvedElsewhere: number;
  causes: CauseCalibration[];
}

export const CALIBRATION = {
  /** Résolutions confirmées d'une cause avant de juger ses vraisemblances. */
  minSample: 5,
  /** Résolutions confirmées sur la plateforme avant de juger les a priori. */
  minPriorSample: 20,
  /** Écart absolu minimal entre vraisemblance actuelle et observée. */
  likelihoodGap: 0.25,
  /** Rapport minimal (ou inverse) entre part observée et part attendue d'une cause. */
  priorRatio: 2,
  /** Part des résolutions où un symptôme sans règle est présent pour proposer une règle. */
  newRuleShare: 0.6,
} as const;

const round = (x: number, digits: number) => Math.round(x * 10 ** digits) / 10 ** digits;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const pct = (x: number) => `${Math.round(x * 100)} %`;

export function calibrate(kb: Pick<KnowledgeSnapshot, 'causes' | 'rules' | 'symptoms'>, samples: FeedbackSample[]): Calibration {
  const known = new Set(kb.causes.map((c) => c.code));
  const symptomCodes = new Set(kb.symptoms.map((s) => s.code));
  const resolved = samples.filter((s) => s.resolved);
  const confirmedSamples = resolved.filter((s) => s.resolvedCause !== null && s.ranked.includes(s.resolvedCause));
  const rankOf = (s: FeedbackSample) => s.ranked.indexOf(s.resolvedCause as string);

  const confirmedOnPlatform = confirmedSamples.filter((s) => known.has(s.resolvedCause as string));
  const totalConfirmed = confirmedOnPlatform.length;
  const priorSum = kb.causes.reduce((a, c) => a + c.prior, 0);

  const causes = kb.causes.map((cause): CauseCalibration => {
    const mine = confirmedOnPlatform.filter((s) => s.resolvedCause === cause.code);
    const first = samples.filter((s) => s.ranked[0] === cause.code);
    const suggestions: CalibrationSuggestion[] = [];

    // A priori : part observée parmi les résolutions confirmées, contre part attendue.
    if (totalConfirmed >= CALIBRATION.minPriorSample && priorSum > 0) {
      const expected = cause.prior / priorSum;
      const observed = (mine.length + 1) / (totalConfirmed + kb.causes.length);
      const ratio = observed / expected;
      const suggested = round(clamp(observed * priorSum, 0.001, 1), 3);
      if ((ratio >= CALIBRATION.priorRatio || ratio <= 1 / CALIBRATION.priorRatio) && suggested !== round(cause.prior, 3)) {
        suggestions.push({
          kind: 'prior',
          symptomCode: null,
          current: cause.prior,
          suggested,
          sample: totalConfirmed,
          reason: `Résout ${pct(observed)} des problèmes confirmés, pour ${pct(expected)} attendus d’après son a priori.`,
        });
      }
    }

    if (mine.length >= CALIBRATION.minSample) {
      const k = mine.length;
      const presence = (code: string) => mine.filter((s) => s.symptoms.includes(code)).length;
      const ruled = new Set<string>();
      // Vraisemblances existantes : P(symptôme | cause) observée, lissée.
      for (const rule of kb.rules.filter((r) => r.causeCode === cause.code)) {
        ruled.add(rule.symptomCode);
        const n = presence(rule.symptomCode);
        const observed = (n + 1) / (k + 2);
        if (Math.abs(observed - rule.likelihood) >= CALIBRATION.likelihoodGap) {
          suggestions.push({
            kind: 'likelihood',
            symptomCode: rule.symptomCode,
            current: rule.likelihood,
            suggested: round(clamp(observed, 0.05, 0.95), 2),
            sample: k,
            reason:
              observed > rule.likelihood
                ? `Signalé dans ${n} des ${k} problèmes résolus par cette cause : plus fréquent que prévu.`
                : `Signalé dans seulement ${n} des ${k} problèmes résolus par cette cause (un symptôme non signalé peut tout de même être présent).`,
          });
        }
      }
      // Symptômes souvent présents sans règle : une règle manque peut-être.
      const others = new Set(mine.flatMap((s) => s.symptoms).filter((c) => !ruled.has(c) && symptomCodes.has(c)));
      for (const code of [...others].sort()) {
        const n = presence(code);
        if (n >= 3 && n / k >= CALIBRATION.newRuleShare) {
          suggestions.push({
            kind: 'new_rule',
            symptomCode: code,
            current: null,
            suggested: round(clamp((n + 1) / (k + 2), 0.05, 0.95), 2),
            sample: k,
            reason: `Présent dans ${n} des ${k} problèmes résolus par cette cause, sans règle qui le relie.`,
          });
        }
      }
    }

    return {
      code: cause.code,
      label: cause.label,
      prior: cause.prior,
      proposedFirst: first.length,
      confirmed: mine.length,
      confirmedFirst: mine.filter((s) => rankOf(s) === 0).length,
      rejectedFirst: first.filter((s) => s.resolvedCause !== cause.code).length,
      suggestions,
    };
  });

  causes.sort((a, b) => b.suggestions.length - a.suggestions.length || b.proposedFirst - a.proposedFirst || a.code.localeCompare(b.code));

  const ranks = confirmedSamples.map(rankOf);
  return {
    feedbackCount: samples.length,
    resolvedCount: resolved.length,
    top1Rate: ranks.length ? round(ranks.filter((r) => r === 0).length / ranks.length, 3) : null,
    top3Rate: ranks.length ? round(ranks.filter((r) => r < 3).length / ranks.length, 3) : null,
    resolvedElsewhere: resolved.length - confirmedSamples.length,
    causes,
  };
}
