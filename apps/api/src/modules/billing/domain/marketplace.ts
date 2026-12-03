/**
 * Règles de la marketplace (docs/03 §2.11). Pur : ni Stripe ni base.
 *
 * Un auteur vend un cours ou un lab qu'il a écrit (relu et publié par le workflow éditorial). Un
 * administrateur valide la mise en vente. Chaque vente payée rapporte au vendeur sa part du
 * montant hors taxes, versable après le délai de remboursement, par Stripe Connect.
 */

export interface MarketplaceSettings {
  /** Part du vendeur sur le montant hors taxes, en % (70 par défaut, réglable par vendeur). */
  sellerSharePct: number;
  /** Jours avant qu'un gain soit versable (remboursements, contestations de paiement). */
  holdDays: number;
  /** Solde minimal pour un versement, en centimes. */
  minPayoutCents: number;
}

const int = (raw: string | undefined, fallback: number, min: number, max: number) => {
  const n = Number(raw);
  return raw !== undefined && raw.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

export function marketplaceSettings(env: Record<string, string | undefined> = process.env): MarketplaceSettings {
  return {
    sellerSharePct: int(env.MARKETPLACE_SELLER_SHARE_PCT, 70, 0, 100),
    holdDays: int(env.MARKETPLACE_HOLD_DAYS, 30, 0, 120),
    minPayoutCents: int(env.MARKETPLACE_MIN_PAYOUT_CENTS, 2000, 100, 1_000_000),
  };
}

/** Prix TTC d'un cours ou d'un lab, de 1 à 500 €. */
export const MIN_PRICE_CENTS = 100;
export const MAX_PRICE_CENTS = 50000;

export type ProductStatus = 'pending' | 'published' | 'rejected' | 'retired';
export type SellerStatus = 'active' | 'suspended' | 'closed';
export type ItemKind = 'course' | 'lab' | 'quiz';

/** Pourquoi ce vendeur ne peut pas mettre ce cours ou ce lab en vente (ou changer son prix), ou null. */
export function listingBlocker(o: {
  seller: SellerStatus | null;
  /** Le cours ou le lab est publié et la personne en est l'autrice (première version publiée). */
  ownsPublishedCourse: boolean;
  /** Lab exigé par une certification : il reste ouvert à tous. */
  requiredByCertification?: boolean;
  /** Quiz relié à une fiche de commande : il accompagne la documentation, ouverte à tous. */
  linkedToCommand?: boolean;
  /** Mise en vente existante d'un autre vendeur. */
  otherSeller: boolean;
  priceCents: number;
}): string | null {
  if (!o.seller) return 'Acceptez d’abord les conditions de vente.';
  if (o.seller !== 'active') return 'Votre compte vendeur n’est pas actif.';
  if (o.requiredByCertification) return 'Ce lab compte pour une certification : il reste ouvert à tous et ne peut pas être vendu.';
  if (o.linkedToCommand) return 'Ce quiz accompagne une fiche de commande : il reste ouvert à tous. Retirez le lien vers la fiche pour le vendre.';
  if (!o.ownsPublishedCourse || o.otherSeller) return 'Seuls les cours, labs et packs d’exercices publiés dont vous êtes l’auteur ou l’autrice peuvent être vendus.';
  if (!Number.isInteger(o.priceCents) || o.priceCents < MIN_PRICE_CENTS || o.priceCents > MAX_PRICE_CENTS) {
    return 'Le prix doit être compris entre 1 € et 500 €.';
  }
  return null;
}

/** Un cours en vente se lit en aperçu (première leçon) ; le reste demande un accès. */
export function lessonLocked(o: { forSale: boolean; hasAccess: boolean; lessonIndex: number }): boolean {
  return o.forSale && !o.hasAccess && o.lessonIndex > 0;
}

/** Un pack d'exercices en vente montre sa première question en aperçu ; les autres demandent un accès. */
export function quizPreviewOnly(o: { forSale: boolean; hasAccess: boolean }): boolean {
  return o.forSale && !o.hasAccess;
}

/** Un lab en vente garde son énoncé public ; ouvrir (ou reprendre) sa machine demande un accès. */
export function labLocked(o: { forSale: boolean; hasAccess: boolean }): boolean {
  return o.forSale && !o.hasAccess;
}

const NOUN: Record<ItemKind, string> = { course: 'cours', lab: 'lab', quiz: 'pack d’exercices' };

/** Pourquoi cette personne ne peut pas acheter ce cours ou ce lab, ou null. */
export function purchaseBlocker(o: {
  enabled: boolean;
  kind?: ItemKind;
  status: ProductStatus;
  sellerActive: boolean;
  isSeller: boolean;
  hasAccess: boolean;
  waiver: boolean;
}): string | null {
  const noun = NOUN[o.kind ?? 'course'];
  if (!o.enabled) return 'Le paiement en ligne n’est pas encore ouvert.';
  if (o.status !== 'published' || !o.sellerActive) return `Ce ${noun} n’est pas en vente.`;
  if (o.isSeller) return `C’est votre propre ${noun}.`;
  if (o.hasAccess) return `Vous avez déjà accès à ce ${noun}.`;
  if (!o.waiver) return `Confirmez l’accès immédiat au ${noun} et le renoncement au droit de rétractation.`;
  return null;
}

/** Gain du vendeur, arrondi au centime inférieur. */
export function sellerCents(netCents: number, pct: number): number {
  if (netCents <= 0 || pct <= 0) return 0;
  return Math.floor((netCents * Math.min(pct, 100)) / 100);
}

/** Pourquoi un versement ne peut pas partir, ou null. */
export function sellerPayoutBlocker(o: {
  enabled: boolean;
  status: SellerStatus;
  payoutsEnabled: boolean;
  availableCents: number;
  minPayoutCents: number;
}): string | null {
  if (!o.enabled) return 'Le paiement en ligne n’est pas encore ouvert.';
  if (o.status === 'suspended') return 'Ce compte vendeur est suspendu.';
  if (!o.payoutsEnabled) return 'Les coordonnées de versement ne sont pas encore complétées chez Stripe.';
  if (o.availableCents < o.minPayoutCents) return `Le solde versable n’atteint pas le minimum (${(o.minPayoutCents / 100).toFixed(2).replace('.', ',')} €).`;
  return null;
}
