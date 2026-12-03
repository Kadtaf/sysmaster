/**
 * Règles de l'affiliation (docs/03 §2.11). Pur : ni Stripe ni base.
 *
 * Un affilié partage son lien d'invitation. Une personne qui l'accepte dans les jours qui suivent la
 * création de son compte, et qui ne s'est jamais abonnée, devient son filleul. Chaque facture
 * d'abonnement payée par le filleul pendant les premiers mois rapporte une commission à l'affilié,
 * versable après le délai de remboursement.
 */
import { randomInt } from 'node:crypto';

export interface AffiliateSettings {
  /** Part de chaque paiement d'abonnement, en % (20 par défaut, réglable par affilié). */
  commissionPct: number;
  /** Mois pendant lesquels les paiements d'un filleul rapportent, à compter de son premier paiement. */
  months: number;
  /** Jours d'attente avant qu'une commission soit versable (remboursements, litiges). */
  holdDays: number;
  /** Solde minimal pour un versement, en centimes. */
  minPayoutCents: number;
  /** Jours après la création du compte pendant lesquels une invitation peut être acceptée. */
  claimWindowDays: number;
}

const int = (raw: string | undefined, fallback: number, min: number, max: number) => {
  const n = Number(raw);
  return raw !== undefined && raw.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

export function affiliateSettings(env: Record<string, string | undefined> = process.env): AffiliateSettings {
  return {
    commissionPct: int(env.AFFILIATE_COMMISSION_PCT, 20, 0, 50),
    months: int(env.AFFILIATE_MONTHS, 12, 1, 36),
    holdDays: int(env.AFFILIATE_HOLD_DAYS, 30, 0, 120),
    minPayoutCents: int(env.AFFILIATE_MIN_PAYOUT_CENTS, 5000, 100, 1_000_000),
    claimWindowDays: int(env.AFFILIATE_CLAIM_DAYS, 30, 1, 365),
  };
}

/** Sans 0/O ni 1/I : un code se recopie sans ambiguïté. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newReferralCode(length = 8): string {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

export function normalizeReferralCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{6,16}$/.test(code) ? code : null;
}

/** Pourquoi cette personne ne peut pas accepter l'invitation, ou null. */
export function claimBlocker(o: {
  affiliate: { userId: string; status: string } | null;
  claimer: { id: string; createdAt: Date; alreadyReferred: boolean; everSubscribed: boolean };
  now: Date;
  windowDays: number;
}): string | null {
  if (!o.affiliate || o.affiliate.status !== 'active') return 'Ce lien d’invitation n’est plus valable.';
  if (o.affiliate.userId === o.claimer.id) return 'Vous ne pouvez pas accepter votre propre invitation.';
  if (o.claimer.alreadyReferred) return 'Vous avez déjà accepté une invitation.';
  if (o.claimer.everSubscribed) return 'L’invitation est réservée aux personnes qui ne se sont jamais abonnées.';
  const ageDays = (o.now.getTime() - o.claimer.createdAt.getTime()) / 86_400_000;
  if (ageDays > o.windowDays) return `L’invitation s’accepte dans les ${o.windowDays} jours qui suivent la création du compte.`;
  return null;
}

/** Commission d'une facture, arrondie au centime inférieur (jamais plus que ce qui est dû). */
export function commissionCents(baseCents: number, pct: number): number {
  if (baseCents <= 0 || pct <= 0) return 0;
  return Math.floor((baseCents * Math.min(pct, 100)) / 100);
}

/** Une facture rapporte si elle tombe dans la période de commission ouverte par le premier paiement. */
export function withinCommissionPeriod(firstPaymentAt: Date | null, invoiceAt: Date, months: number): boolean {
  if (!firstPaymentAt) return true;
  const end = new Date(firstPaymentAt);
  end.setUTCMonth(end.getUTCMonth() + months);
  return invoiceAt < end;
}

export function availableAt(paidAt: Date, holdDays: number): Date {
  return new Date(paidAt.getTime() + holdDays * 86_400_000);
}

/** Pourquoi un versement ne peut pas partir, ou null. */
export function payoutBlocker(o: {
  enabled: boolean;
  status: string;
  connected: boolean;
  payoutsEnabled: boolean;
  availableCents: number;
  minPayoutCents: number;
  payoutInProgress: boolean;
}): string | null {
  if (!o.enabled) return 'Le paiement en ligne n’est pas encore ouvert.';
  if (o.status === 'suspended') return 'Ce compte d’affiliation est suspendu.';
  if (o.status === 'closed') return 'Ce compte d’affiliation est fermé.';
  if (!o.connected || !o.payoutsEnabled) return 'Les coordonnées de versement ne sont pas encore complétées chez Stripe.';
  if (o.payoutInProgress) return 'Un versement est déjà en cours.';
  if (o.availableCents < o.minPayoutCents) return `Le solde versable n’atteint pas le minimum (${(o.minPayoutCents / 100).toFixed(2).replace('.', ',')} €).`;
  return null;
}
