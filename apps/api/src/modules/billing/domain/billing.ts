/**
 * Règles de facturation (docs/03 §2.11). Pur : aucune dépendance à Stripe ni à la base.
 */
import type { SubscriptionStatus } from '@sysmaster/contracts';

export const FREE_PLAN = 'free';

/**
 * États qui donnent accès à l'offre payée. « past_due » garde l'accès pendant les relances de
 * Stripe (environ trois semaines) : couper au premier refus de carte punirait une carte expirée.
 */
export const ENTITLED_STATUSES: readonly SubscriptionStatus[] = ['active', 'trialing', 'past_due'];

/** Un abonnement qui n'est pas terminé : en souscrire un second ferait payer deux fois. */
export const OPEN_STATUSES: readonly SubscriptionStatus[] = [...ENTITLED_STATUSES, 'incomplete', 'unpaid', 'paused'];

export interface SubscriptionState {
  plan: string;
  status: SubscriptionStatus;
  currentPeriodEnd: Date | null;
}

/** Rang des offres individuelles : un siège Pro l'emporte sur un abonnement Premium, pas l'inverse. */
const PLAN_RANK: Record<string, number> = { free: 0, premium: 1, pro: 2 };
const rank = (plan: string) => PLAN_RANK[plan] ?? 0;

/**
 * Offre qui s'applique : la meilleure entre l'abonnement en règle et le siège d'une licence
 * d'organisation en cours (docs/03 §2.11), sinon l'offre gratuite.
 */
export function effectivePlan(subscriptions: readonly SubscriptionState[], seatPlan: string | null = null): string {
  const entitled = subscriptions.find((s) => ENTITLED_STATUSES.includes(s.status))?.plan ?? FREE_PLAN;
  return seatPlan && rank(seatPlan) > rank(entitled) ? seatPlan : entitled;
}

/** Plafond « illimité » d'usage raisonnable : protège le budget IA contre un script. */
export const UNLIMITED_FAIR_USE = 500;

/** Questions à l'IA par jour d'une offre (null : pas de plafond dans l'offre). */
export function aiQuestionsPerDay(features: Record<string, unknown>): number | null {
  const v = features['ai.questions_per_day'];
  if (v === 'unlimited') return null;
  return typeof v === 'number' && v >= 0 ? v : 0;
}

export function certificationDiscountPct(features: Record<string, unknown>): number {
  const v = features['certifications.discount_pct'];
  return typeof v === 'number' && v > 0 && v <= 100 ? v : 0;
}

/** Plafond appliqué par le quota IA : null (offre illimitée) devient le plafond d'usage raisonnable. */
export function aiDailyCap(features: Record<string, unknown>): number {
  return aiQuestionsPerDay(features) ?? UNLIMITED_FAIR_USE;
}

/**
 * Plafonds d'usage d'une offre (docs/03 §2.11). Une clé absente ne limite rien : seule une offre
 * qui déclare un plafond en impose un (les offres d'organisation n'en déclarent pas).
 */
export interface PlanLimits {
  /** Catégories de labs ouvertes ; null : toutes. */
  labCategories: string[] | null;
  /** Heures de labs par mois civil ; null : sans plafond. */
  labHoursPerMonth: number | null;
  /** Lectures par l'IA (analyse d'un problème, capture d'écran) par mois civil ; null : sans plafond. */
  aiDiagnosticsPerMonth: number | null;
}

const countOrUnlimited = (v: unknown): number | null => (typeof v === 'number' && v >= 0 ? v : null);

export function planLimits(features: Record<string, unknown>): PlanLimits {
  const cats = features['labs.categories'];
  return {
    labCategories: Array.isArray(cats) ? cats.filter((c): c is string => typeof c === 'string') : null,
    labHoursPerMonth: countOrUnlimited(features['labs.hours_per_month']),
    aiDiagnosticsPerMonth: countOrUnlimited(features['ai.diagnostics_per_month']),
  };
}

/** Début du mois civil en cours (UTC) : les compteurs mensuels repartent de zéro le 1er. */
export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Pourquoi ce lab ne peut pas démarrer avec cette offre, ou null. */
export function labBlocker(limits: PlanLimits, o: { category: string; usedMinutes: number }): string | null {
  if (limits.labCategories && !limits.labCategories.includes(o.category)) {
    return `Les labs « ${o.category} » ne sont pas inclus dans votre offre : passez à une offre supérieure pour y accéder.`;
  }
  if (limits.labHoursPerMonth !== null && o.usedMinutes >= limits.labHoursPerMonth * 60) {
    return `Vous avez utilisé vos ${limits.labHoursPerMonth} h de labs ce mois-ci : le compteur repart le 1er du mois, ou passez à une offre supérieure.`;
  }
  return null;
}

/** Pourquoi une nouvelle lecture par l'IA est refusée ce mois-ci, ou null. */
export function aiDiagnosticBlocker(limits: PlanLimits, used: number): string | null {
  if (limits.aiDiagnosticsPerMonth === null || used < limits.aiDiagnosticsPerMonth) return null;
  return `Vous avez utilisé vos ${limits.aiDiagnosticsPerMonth} diagnostics par l’IA de ce mois-ci : le compteur repart le 1er du mois, ou passez à une offre supérieure.`;
}

/** Durée d'essai gratuit (TRIAL_DAYS) : 7 jours par défaut, 0 pour ne pas en proposer, 30 au plus. */
export const DEFAULT_TRIAL_DAYS = 7;
export function parseTrialDays(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_TRIAL_DAYS;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, 30) : DEFAULT_TRIAL_DAYS;
}

/**
 * Essai offert au premier abonnement seulement. Un paiement abandonné (incomplete, expiré) n'a pas
 * ouvert d'abonnement : il ne consomme pas l'essai.
 */
export function trialDaysFor(configured: number, history: readonly SubscriptionState[]): number {
  return history.some((s) => s.status !== 'incomplete' && s.status !== 'incomplete_expired') ? 0 : configured;
}

/** Pourquoi le paiement est refusé, ou null. */
export function checkoutBlocker(opts: { enabled: boolean; priceId: string | null; open: readonly SubscriptionState[] }): string | null {
  if (!opts.enabled) return 'Le paiement en ligne n’est pas encore ouvert.';
  if (!opts.priceId) return 'Cette offre ne peut pas encore être souscrite en ligne.';
  if (opts.open.some((s) => OPEN_STATUSES.includes(s.status))) {
    return 'Vous avez déjà un abonnement : changez d’offre ou résiliez depuis « Gérer mon abonnement ».';
  }
  return null;
}

/**
 * Correspondance offre ↔ prix Stripe, lue dans STRIPE_PRICES (« premium:price_…,pro:price_… »).
 * Les prix vivent dans Stripe : la base ne garde que l'affichage.
 */
export function parsePriceMap(raw: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const pair of (raw ?? '').split(',')) {
    const [plan, price] = pair.split(':').map((s) => s?.trim());
    if (plan && price && /^price_[A-Za-z0-9]+$/.test(price)) map.set(plan, price);
  }
  return map;
}

/** Le plus récent l'emporte : un webhook en retard ne doit pas défaire un état plus neuf. */
export function isStale(lastEventAt: Date | null, eventAt: Date): boolean {
  return lastEventAt !== null && eventAt < lastEventAt;
}

/** Prix d'un examen après la remise de l'offre, arrondi au centime. */
export function examPrice(listCents: number, discountPct: number): number {
  const pct = Math.min(100, Math.max(0, discountPct));
  return Math.round((listCents * (100 - pct)) / 100);
}

/**
 * Un examen se paie seulement si le paiement est ouvert et que son prix (après remise) n'est pas nul.
 * Paiement fermé : les examens restent ouverts comme avant, rien n'est durci.
 */
export function examPaymentRequired(enabled: boolean, amountCents: number): boolean {
  return enabled && amountCents > 0;
}
