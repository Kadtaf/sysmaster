/**
 * Codes promo : règles pures (validité, montant). L'utilisation est notée quand le paiement aboutit ;
 * deux paiements simultanés peuvent donc dépasser le plafond d'une unité, ce qui est accepté.
 */
export type CouponUse = 'subscription' | 'exam';

export interface Coupon {
  id: string;
  code: string;
  percentOff: number;
  appliesTo: CouponUse[];
  subscriptionMonths: number;
  expiresAt: Date | null;
  maxRedemptions: number | null;
  active: boolean;
  redemptions: number;
}

/** Saisi par une personne : espaces retirés, majuscules. null si la forme est impossible. */
export function normalizeCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) ? code : null;
}

/** Raison de refuser le code pour cet usage, ou null s'il s'applique. Le même message pour un code inconnu ou inactif. */
export function couponBlocker(c: Coupon | null, use: CouponUse, o: { now: Date; alreadyUsed: boolean }): string | null {
  if (!c || !c.active) return 'Ce code promo n’existe pas ou n’est plus actif.';
  if (c.expiresAt && c.expiresAt.getTime() <= o.now.getTime()) return 'Ce code promo a expiré.';
  if (!c.appliesTo.includes(use)) return use === 'exam' ? 'Ce code promo ne s’applique pas aux examens.' : 'Ce code promo ne s’applique pas aux abonnements.';
  if (o.alreadyUsed) return 'Vous avez déjà utilisé ce code promo.';
  if (c.maxRedemptions !== null && c.redemptions >= c.maxRedemptions) return 'Ce code promo a atteint son nombre d’utilisations.';
  return null;
}

/** Montant après remise, arrondi au centime le plus proche. */
export function discounted(amountCents: number, percentOff: number): number {
  return Math.max(0, Math.round((amountCents * (100 - percentOff)) / 100));
}

/** Identifiant de la remise Stripe d'un code : stable, pour ne la créer qu'une fois. */
export const stripeCouponId = (code: string) => `sysmaster-${code.toLowerCase()}`;
