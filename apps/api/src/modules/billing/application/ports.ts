import type { Coupon } from '../domain/coupons';
import type { BillingInvoiceDto, SubscriptionStatus } from '@sysmaster/contracts';
import type { SubscriptionState } from '../domain/billing';

/** Événement Stripe ramené à ce qui compte pour la plateforme. */
export type BillingEvent =
  | { kind: 'checkout_completed'; customerId: string; userId: string | null; /** Code promo SysMaster appliqué (métadonnée). */ couponId: string | null }
  | {
      kind: 'subscription';
      subscriptionId: string;
      customerId: string;
      priceId: string | null;
      status: SubscriptionStatus;
      currentPeriodEnd: Date | null;
      cancelAtPeriodEnd: boolean;
      /** Repris des métadonnées posées au paiement, au cas où le client ne serait pas encore lié. */
      userId: string | null;
    }
  | {
      /** Paiement d'un examen : payé, en attente (prélèvement), échoué ou session expirée. */
      kind: 'exam_payment';
      purchaseId: string;
      checkoutSessionId: string;
      paymentIntentId: string | null;
      outcome: 'paid' | 'pending' | 'failed' | 'expired';
    }
  | {
      /** Paiement d'une commande de licence d'organisation (mêmes issues qu'un examen). */
      kind: 'seat_payment';
      purchaseId: string;
      checkoutSessionId: string;
      paymentIntentId: string | null;
      outcome: 'paid' | 'pending' | 'failed' | 'expired';
    }
  | {
      /** Paiement d'un cours de la marketplace ; montant TTC et taxes connus quand il est payé. */
      kind: 'marketplace_payment';
      orderId: string;
      checkoutSessionId: string;
      paymentIntentId: string | null;
      outcome: 'paid' | 'pending' | 'failed' | 'expired';
      amountCents: number;
      taxCents: number;
    }
  | { kind: 'refund'; paymentIntentId: string }
  | {
      kind: 'invoice';
      invoiceId: string;
      customerId: string;
      amountCents: number;
      currency: string;
      status: string;
      url: string | null;
      issuedAt: Date;
      /** Facture d'un abonnement (et non d'un examen ou d'une licence). */
      subscription: boolean;
      /** Montant payé hors taxes, base des commissions d'affiliation (0 si non payée). */
      baseCents: number;
    };

export interface VerifiedEvent {
  id: string;
  type: string;
  createdAt: Date;
  /** null : type d'événement sans effet ici (il est quand même noté, pour l'idempotence). */
  event: BillingEvent | null;
}

export class InvalidWebhookError extends Error {}

/** Ce que la plateforme demande au prestataire de paiement (Stripe). */
export abstract class PaymentGateway {
  /** Faux sans clé secrète ni secret de webhook : aucun appel ne part. */
  abstract readonly enabled: boolean;
  abstract priceFor(plan: string): string | null;
  abstract planForPrice(priceId: string): string | null;
  abstract createCustomer(userId: string): Promise<string>;
  /** `coupon` : remise Stripe à appliquer (code promo SysMaster), notée aussi dans les métadonnées. */
  abstract createCheckout(opts: {
    customerId: string; priceId: string; userId: string; successUrl: string; cancelUrl: string;
    coupon?: { id: string; stripeCouponId: string };
    /** Jours d'essai gratuit avant le premier prélèvement (0 : aucun). */
    trialDays?: number;
  }): Promise<string>;
  /** Crée la remise Stripe d'un code promo si elle n'existe pas encore (idempotent). */
  abstract ensureCoupon(o: { stripeCouponId: string; code: string; percentOff: number; months: number }): Promise<void>;
  abstract createPortal(customerId: string, returnUrl: string): Promise<string>;
  /** Paiement unique d'un examen (montant calculé ici, remise comprise). Renvoie l'adresse et l'identifiant de session. */
  abstract createExamCheckout(o: {
    customerId: string; userId: string; purchaseId: string; name: string; amountCents: number; currency: string; successUrl: string; cancelUrl: string;
  }): Promise<{ url: string; sessionId: string }>;
  /** Paiement unique d'une commande de sièges : `quantity` sièges à `unitAmountCents` chacun. */
  abstract createSeatCheckout(o: {
    customerId: string; userId: string; purchaseId: string; name: string; quantity: number; unitAmountCents: number; currency: string;
    successUrl: string; cancelUrl: string;
  }): Promise<{ url: string; sessionId: string }>;
  /**
   * Résilie l'abonnement tout de suite, sans attendre la fin de la période (effacement du compte).
   * Sans effet sur un abonnement déjà résilié ou inconnu de Stripe.
   */
  abstract cancelSubscriptionNow(subscriptionId: string): Promise<void>;
  /** Remboursement total d'un paiement. Sans effet s'il est déjà remboursé. */
  abstract refundPayment(paymentIntentId: string): Promise<void>;
  /**
   * Versements aux affiliés et aux vendeurs (Stripe Connect, comptes Express). Le compte se crée sans donnée
   * personnelle : la personne les saisit elle-même chez Stripe, qui vérifie son identité.
   */
  abstract createConnectAccount(userId: string): Promise<string>;
  /** Lien à usage unique vers le formulaire Stripe du compte de versement. */
  abstract connectOnboardingLink(accountId: string, refreshUrl: string, returnUrl: string): Promise<string>;
  /** Lien vers l'espace Stripe de l'affilié (versements reçus, coordonnées bancaires). */
  abstract connectDashboardLink(accountId: string): Promise<string>;
  /** Le compte peut recevoir des virements (identité vérifiée, compte bancaire renseigné). */
  abstract connectPayoutsEnabled(accountId: string): Promise<boolean>;
  /** Virement vers le compte de l'affilié ; idempotent par versement. Renvoie l'identifiant Stripe. */
  abstract transfer(o: { accountId: string; amountCents: number; currency: string; payoutId: string }): Promise<string>;
  /** Paiement unique d'un cours de la marketplace (le vendeur est payé plus tard, par virement). */
  abstract createCourseCheckout(o: {
    customerId: string; userId: string; orderId: string; name: string; amountCents: number; currency: string; successUrl: string; cancelUrl: string;
  }): Promise<{ url: string; sessionId: string }>;
  /** Vérifie la signature et traduit l'événement. Lève InvalidWebhookError si la signature est fausse. */
  abstract verifyWebhook(rawBody: Buffer, signature: string | undefined): VerifiedEvent;
}

export interface StoredSubscription extends SubscriptionState {
  stripeSubscriptionId: string;
  cancelAtPeriodEnd: boolean;
}

export interface PlanRow {
  code: string;
  name: string;
  priceCents: number | null;
  currency: string;
  interval: 'month' | 'year' | null;
  perSeat: boolean;
  features: Record<string, unknown>;
}

export interface SeatLicence {
  plan: string;
  organization: string;
  endsAt: Date | null;
}

export interface LicenceSnapshot {
  id: string;
  name: string;
  kind: 'company' | 'training_center' | 'school' | 'university';
  seats: number;
  /** Membres et invitations en attente. */
  used: number;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface NewSeatPurchase {
  buyerId: string;
  organizationId: string | null;
  action: 'new' | 'renew' | 'add_seats';
  kind: LicenceSnapshot['kind'];
  name: string;
  plan: string;
  seats: number;
  unitPriceCents: number;
  amountCents: number;
  currency: string;
}

export abstract class BillingRepository {
  /** Licence d'une organisation : sièges, sièges pris et dates. */
  abstract licence(orgId: string): Promise<LicenceSnapshot | null>;
  abstract createSeatPurchase(p: NewSeatPurchase): Promise<string>;
  abstract attachSeatCheckout(purchaseId: string, checkoutSessionId: string): Promise<void>;
  /** Fixe (ou retire, null) le prix en ligne d'un siège pour une offre par siège ; journalisé. */
  abstract setSeatPrice(plan: string, priceCents: number | null, adminId: string): Promise<boolean>;
  abstract plans(): Promise<PlanRow[]>;
  abstract features(plan: string): Promise<Record<string, unknown>>;
  /** Remplace les plafonds d'une offre (fusionnés dans ses features) ; journalisé. Faux si l'offre est inconnue. */
  abstract setPlanLimits(plan: string, limits: Record<string, unknown>, adminId: string): Promise<boolean>;
  /** Minutes de labs ouverts depuis `since` (une session compte jusqu'à sa fin, ou son expiration). */
  abstract labMinutesSince(userId: string, since: Date): Promise<number>;
  /** Lectures par l'IA abouties (analyse d'un problème, capture d'écran) depuis `since`. */
  abstract aiDiagnosticsSince(userId: string, since: Date): Promise<number>;
  abstract customerId(userId: string): Promise<string | null>;
  /** Lie un client Stripe à la personne ; renvoie celui déjà lié si une requête concurrente a gagné. */
  abstract linkCustomer(userId: string, customerId: string): Promise<string>;
  abstract subscriptions(userId: string): Promise<StoredSubscription[]>;
  /** Siège d'une licence d'organisation en cours (la plus favorable s'il y en a plusieurs), ou null. */
  abstract seatLicence(userId: string): Promise<SeatLicence | null>;
  abstract invoices(userId: string, limit: number): Promise<BillingInvoiceDto[]>;
  /** Abonnements Stripe encore en cours (ni résiliés ni expirés), à résilier si le compte est effacé. */
  abstract openSubscriptionIds(userId: string): Promise<string[]>;
  /** Paiements d'examens payés et pas encore utilisés (identifiants de paiement Stripe). */
  abstract unusedExamPayments(userId: string): Promise<string[]>;
  abstract markExamRefunded(paymentIntentId: string): Promise<void>;
  /** Une suppression du compte est demandée : on ne fait plus payer. */
  abstract erasureScheduled(userId: string): Promise<boolean>;
  /**
   * `couponId`/`couponPct` : code promo appliqué. `free` : montant nul (code à 100 %), l'achat est payé
   * tout de suite et l'utilisation du code notée dans la même transaction.
   */
  abstract createExamPurchase(p: {
    userId: string; code: string; listPriceCents: number; discountPct: number; amountCents: number; currency: string;
    couponId?: string | null; couponPct?: number; free?: boolean;
  }): Promise<string>;
  abstract findCoupon(code: string): Promise<Coupon | null>;
  abstract couponUsedBy(couponId: string, userId: string): Promise<boolean>;
  abstract setStripeCouponId(couponId: string, stripeCouponId: string): Promise<void>;
  abstract stripeCouponIdOf(couponId: string): Promise<string | null>;
  abstract coupons(): Promise<(Coupon & { createdAt: Date })[]>;
  /** null si le code existe déjà. */
  abstract createCoupon(c: Omit<Coupon, 'id' | 'redemptions' | 'active'>, adminId: string): Promise<string | null>;
  abstract updateCoupon(id: string, patch: { active?: boolean; expiresAt?: Date | null; maxRedemptions?: number | null }, adminId: string): Promise<boolean>;
  abstract attachCheckout(purchaseId: string, checkoutSessionId: string): Promise<void>;
  /** Achat payé et pas encore utilisé pour cette certification. */
  abstract hasUnusedExamPurchase(userId: string, code: string): Promise<boolean>;
  /** Certifications pour lesquelles la personne a une tentative payée non utilisée. */
  abstract examCredits(userId: string): Promise<Set<string>>;
  /** Consomme un achat payé (verrou de ligne : deux démarrages simultanés ne consomment qu'un achat). */
  abstract consumeExamPurchase(userId: string, code: string): Promise<string | null>;
  abstract releaseExamPurchase(purchaseId: string): Promise<void>;
  abstract linkExamSession(purchaseId: string, examSessionId: string): Promise<void>;
  /**
   * Applique un événement une seule fois (idempotence par identifiant Stripe), dans une transaction.
   * Renvoie false si l'événement avait déjà été traité.
   */
  abstract applyEvent(e: VerifiedEvent, planForPrice: (priceId: string) => string | null): Promise<boolean>;
}
