import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type {
  AdminAffiliateCommissionDto, AdminAffiliateDto, AdminAffiliateUpdateInput, AffiliateProgramDto, AffiliateStatusDto, InvitationDto, RedirectDto,
} from '@sysmaster/contracts';
import { leaderboardName } from '../../gamification/domain/rules';
import { webUrl } from '../../../shared/web/web-url';
import { affiliateSettings, claimBlocker, newReferralCode, normalizeReferralCode, payoutBlocker } from '../domain/affiliation';
import { AffiliateRepository, AffiliateRow } from './affiliate.ports';
import { PaymentGateway } from './ports';

/** Erreur de Stripe qui dit non (et non une réponse perdue). */
function isDefiniteRefusal(err: unknown): boolean {
  const type = (err as { type?: string })?.type;
  return type === 'StripeInvalidRequestError' || type === 'StripePermissionError' || type === 'StripeCardError';
}

/**
 * Programme d'affiliation (docs/03 §2.11). On adhère, on invite, et les commissions naissent des
 * factures d'abonnement payées par les filleuls (webhook Stripe, PgBillingRepository). Les versements
 * passent par Stripe Connect : fermés tant que le paiement l'est.
 */
@Injectable()
export class AffiliateService {
  private readonly logger = new Logger(AffiliateService.name);
  private readonly settings = affiliateSettings();

  constructor(
    private readonly repo: AffiliateRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  program(): AffiliateProgramDto {
    const s = this.settings;
    return {
      paymentEnabled: this.gateway.enabled, commissionPct: s.commissionPct, months: s.months, holdDays: s.holdDays,
      minPayoutCents: s.minPayoutCents, claimWindowDays: s.claimWindowDays,
    };
  }

  async status(userId: string, now = new Date()): Promise<AffiliateStatusDto> {
    let a = await this.repo.byUser(userId);
    if (a) a = await this.refreshConnect(a);
    if (!a) return { program: this.program(), affiliate: null };
    const [totals, commissions, payouts] = await Promise.all([
      this.repo.totals(a.id, now), this.repo.commissions(a.id, now, 50), this.repo.payouts(a.id, 20),
    ]);
    return {
      program: this.program(),
      affiliate: {
        code: a.code, status: a.status, commissionPct: a.commissionPct, joinedAt: a.createdAt.toISOString(),
        referrals: totals.referrals, converted: totals.converted,
        pendingCents: totals.pendingCents, availableCents: totals.availableCents, paidCents: totals.paidCents,
        connected: a.connectAccountId !== null, payoutsEnabled: a.payoutsEnabled, commissions, payouts,
      },
    };
  }

  /** L'état du compte de versement se relit chez Stripe : la personne le complète là-bas. */
  private async refreshConnect(a: AffiliateRow): Promise<AffiliateRow> {
    if (!this.gateway.enabled || !a.connectAccountId) return a;
    try {
      const enabled = await this.gateway.connectPayoutsEnabled(a.connectAccountId);
      if (enabled !== a.payoutsEnabled) await this.repo.setPayoutsEnabled(a.id, enabled);
      return { ...a, payoutsEnabled: enabled };
    } catch (err) {
      this.logger.warn(`Compte de versement ${a.connectAccountId} illisible : ${(err as Error).message}`);
      return a;
    }
  }

  async join(userId: string): Promise<AffiliateStatusDto> {
    if (!(await this.repo.byUser(userId))) {
      // Un code tiré au hasard peut déjà exister : on en tire un autre.
      for (let i = 0; i < 5; i++) {
        if (await this.repo.create(userId, newReferralCode(), this.settings.commissionPct)) break;
        if (await this.repo.byUser(userId)) break;
      }
    }
    return this.status(userId);
  }

  async invitation(rawCode: string): Promise<InvitationDto> {
    const code = normalizeReferralCode(rawCode);
    const a = code ? await this.repo.byCode(code) : null;
    const valid = a?.status === 'active';
    return { code: code ?? rawCode.slice(0, 16), valid, invitedBy: valid ? leaderboardName(a.displayName) : null };
  }

  async claim(userId: string, rawCode: string, now = new Date()): Promise<void> {
    const code = normalizeReferralCode(rawCode);
    const affiliate = code ? await this.repo.byCode(code) : null;
    const ctx = await this.repo.claimContext(userId);
    if (!ctx) throw new NotFoundException();
    const blocker = claimBlocker({
      affiliate, claimer: { id: userId, ...ctx }, now, windowDays: this.settings.claimWindowDays,
    });
    if (blocker) throw new ConflictException(blocker);
    if (!(await this.repo.createReferral(affiliate!.id, userId))) throw new ConflictException('Vous avez déjà accepté une invitation.');
  }

  /** Formulaire Stripe du compte de versement (créé au premier passage). */
  async connectOnboarding(userId: string): Promise<RedirectDto> {
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert : les versements aussi.');
    const a = await this.repo.byUser(userId);
    if (!a) throw new NotFoundException('Rejoignez d’abord le programme.');
    if (a.status !== 'active') throw new ForbiddenException('Ce compte d’affiliation n’est pas actif.');
    let account = a.connectAccountId;
    if (!account) {
      account = await this.gateway.createConnectAccount(userId);
      await this.repo.setConnectAccount(a.id, account);
    }
    const page = `${webUrl()}/affiliation`;
    if (a.payoutsEnabled) return { url: await this.gateway.connectDashboardLink(account) };
    return { url: await this.gateway.connectOnboardingLink(account, `${page}?versements=relancer`, `${page}?versements=retour`) };
  }

  // --- Administration ---------------------------------------------------------------

  async list(now = new Date()): Promise<AdminAffiliateDto[]> {
    return (await this.repo.list(now)).map((a) => ({
      id: a.id, name: a.name, email: a.email, code: a.code, status: a.status, commissionPct: a.commissionPct, joinedAt: a.createdAt.toISOString(),
      referrals: a.referrals, converted: a.converted, pendingCents: a.pendingCents, availableCents: a.availableCents, paidCents: a.paidCents,
      payoutsEnabled: a.payoutsEnabled, payoutInProgress: a.payoutInProgress,
    }));
  }

  async adminCommissions(affiliateId: string, now = new Date()): Promise<AdminAffiliateCommissionDto[]> {
    if (!(await this.repo.byId(affiliateId))) throw new NotFoundException();
    return this.repo.adminCommissions(affiliateId, now, 200);
  }

  async update(affiliateId: string, patch: AdminAffiliateUpdateInput, adminId: string): Promise<void> {
    if (!(await this.repo.update(affiliateId, patch, adminId))) throw new NotFoundException('Affilié introuvable ou fermé.');
  }

  async voidCommission(commissionId: string, reason: string, adminId: string): Promise<void> {
    if (!(await this.repo.voidCommission(commissionId, reason, adminId))) {
      throw new ConflictException('Cette commission est déjà versée ou annulée, ou un versement est en cours.');
    }
  }

  /** Verse le solde versable d'un affilié sur son compte Stripe. Renvoie le montant versé. */
  async payout(affiliateId: string, adminId: string, now = new Date()): Promise<{ amountCents: number }> {
    let a = await this.repo.byId(affiliateId);
    if (!a) throw new NotFoundException();
    a = await this.refreshConnect(a);
    const totals = await this.repo.totals(a.id, now);
    // Un versement resté en cours se reprend, quel que soit le solde.
    const blocker = totals.payoutInProgress && a.connectAccountId ? null : payoutBlocker({
      enabled: this.gateway.enabled, status: a.status, connected: a.connectAccountId !== null, payoutsEnabled: a.payoutsEnabled,
      availableCents: totals.availableCents, minPayoutCents: this.settings.minPayoutCents, payoutInProgress: false,
    });
    if (blocker) throw new ConflictException(blocker);
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert.');
    const started = await this.repo.startPayout(a.id, now, adminId);
    if (!started) throw new ConflictException('Rien à verser.');
    try {
      const transferId = await this.gateway.transfer({ accountId: a.connectAccountId!, amountCents: started.amountCents, currency: started.currency, payoutId: started.payoutId });
      await this.repo.completePayout(started, transferId);
      return { amountCents: started.amountCents };
    } catch (err) {
      const message = (err as Error).message;
      // Refus net de Stripe (solde insuffisant, compte invalide) : le versement échoue et le solde
      // redevient versable. Réponse perdue (réseau) : il reste en cours, et « Verser » le reprend.
      if (isDefiniteRefusal(err)) {
        this.logger.error(`Versement ${started.payoutId} refusé par Stripe : ${message}`);
        await this.repo.failPayout(started.payoutId, message);
        throw new ConflictException(`Stripe a refusé le virement : ${message}`);
      }
      this.logger.error(`Versement ${started.payoutId} sans réponse de Stripe : ${message}`);
      throw new ServiceUnavailableException('Stripe n’a pas répondu : le versement reste en cours, relancez « Verser » pour le reprendre sans risque de double paiement.');
    }
  }
}
