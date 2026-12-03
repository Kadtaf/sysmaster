import type { AdminAffiliateCommissionDto, AffiliateCommissionDto, AffiliatePayoutDto } from '@sysmaster/contracts';

export type AffiliateStatus = 'active' | 'suspended' | 'closed';

export interface AffiliateRow {
  id: string;
  userId: string;
  code: string;
  status: AffiliateStatus;
  commissionPct: number;
  connectAccountId: string | null;
  payoutsEnabled: boolean;
  createdAt: Date;
}

export interface AffiliateTotals {
  referrals: number;
  converted: number;
  pendingCents: number;
  availableCents: number;
  paidCents: number;
  payoutInProgress: boolean;
}

export interface AdminAffiliateRow extends AffiliateRow, AffiliateTotals {
  name: string;
  email: string;
}

export interface ClaimContext {
  createdAt: Date;
  alreadyReferred: boolean;
  everSubscribed: boolean;
}

/** Versement réservé : montant figé et commissions concernées, en attendant le virement Stripe. */
export interface StartedPayout {
  payoutId: string;
  amountCents: number;
  currency: string;
  commissionIds: string[];
}

export abstract class AffiliateRepository {
  abstract byUser(userId: string): Promise<AffiliateRow | null>;
  abstract byId(id: string): Promise<AffiliateRow | null>;
  /** Affilié d'un code, avec le nom affiché de la personne (pour la page d'invitation). */
  abstract byCode(code: string): Promise<(AffiliateRow & { displayName: string }) | null>;
  /** Crée l'adhésion ; null si le code tiré existe déjà (l'appelant en tire un autre). */
  abstract create(userId: string, code: string, commissionPct: number): Promise<AffiliateRow | null>;
  abstract totals(affiliateId: string, now: Date): Promise<AffiliateTotals>;
  abstract commissions(affiliateId: string, now: Date, limit: number): Promise<AffiliateCommissionDto[]>;
  abstract adminCommissions(affiliateId: string, now: Date, limit: number): Promise<AdminAffiliateCommissionDto[]>;
  abstract payouts(affiliateId: string, limit: number): Promise<AffiliatePayoutDto[]>;
  abstract claimContext(userId: string): Promise<ClaimContext | null>;
  /** Faux si la personne a déjà un parrain (course entre deux invitations). */
  abstract createReferral(affiliateId: string, userId: string): Promise<boolean>;
  abstract setConnectAccount(affiliateId: string, accountId: string): Promise<void>;
  abstract setPayoutsEnabled(affiliateId: string, enabled: boolean): Promise<void>;
  abstract list(now: Date): Promise<AdminAffiliateRow[]>;
  /** Journalisé. Faux si l'affilié est inconnu ou fermé. */
  abstract update(id: string, patch: { status?: 'active' | 'suspended'; commissionPct?: number }, adminId: string): Promise<boolean>;
  /** Annule une commission pas encore versée ; journalisé. Faux sinon. */
  abstract voidCommission(id: string, reason: string, adminId: string): Promise<boolean>;
  /**
   * Réserve un versement : verrouille l'affilié, refuse s'il y en a déjà un en cours, additionne les
   * commissions versables à `now`. Null si rien n'est versable.
   */
  abstract startPayout(affiliateId: string, now: Date, adminId: string): Promise<StartedPayout | null>;
  abstract completePayout(p: StartedPayout, transferId: string): Promise<void>;
  abstract failPayout(payoutId: string, failure: string): Promise<void>;
}
