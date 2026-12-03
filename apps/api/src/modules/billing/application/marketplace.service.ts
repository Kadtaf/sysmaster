import {
  ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import type {
  AdminProductDto, AdminSellerDto, AdminSellerUpdateInput, MarketplaceItemDto, MarketplaceProgramDto, RedirectDto, SalesReportRowDto,
  SellerStatusDto,
} from '@sysmaster/contracts';
import { webUrl } from '../../../shared/web/web-url';
import {
  ItemKind, listingBlocker, marketplaceSettings, MAX_PRICE_CENTS, MIN_PRICE_CENTS, purchaseBlocker, sellerPayoutBlocker,
} from '../domain/marketplace';
import { BillingService } from './billing.service';
import { MarketplaceRepository } from './marketplace.ports';
import { PayoutAccountService } from './payout-account.service';
import { PaymentGateway } from './ports';

/** Erreur de Stripe qui dit non (et non une réponse perdue). */
function isDefiniteRefusal(err: unknown): boolean {
  const type = (err as { type?: string })?.type;
  return type === 'StripeInvalidRequestError' || type === 'StripePermissionError' || type === 'StripeCardError';
}

/**
 * Marketplace (docs/03 §2.11) : les auteurs vendent leurs cours, labs et packs d'exercices relus. Le paiement passe par Stripe
 * Checkout sur le compte de la plateforme ; le vendeur reçoit sa part plus tard, par virement Stripe
 * Connect. Tout est fermé tant que le paiement l'est.
 */
@Injectable()
export class MarketplaceService {
  private readonly logger = new Logger(MarketplaceService.name);
  private readonly settings = marketplaceSettings();

  constructor(
    private readonly repo: MarketplaceRepository,
    private readonly gateway: PaymentGateway,
    private readonly billing: BillingService,
    private readonly payoutAccounts: PayoutAccountService,
  ) {}

  program(): MarketplaceProgramDto {
    const s = this.settings;
    return {
      paymentEnabled: this.gateway.enabled, sellerSharePct: s.sellerSharePct, holdDays: s.holdDays, minPayoutCents: s.minPayoutCents,
      minPriceCents: MIN_PRICE_CENTS, maxPriceCents: MAX_PRICE_CENTS,
    };
  }

  catalog(): Promise<MarketplaceItemDto[]> {
    return this.repo.catalog();
  }

  async status(userId: string, now = new Date()): Promise<SellerStatusDto> {
    const seller = await this.repo.seller(userId);
    if (!seller) return { program: this.program(), seller: null };
    const [account, totals, items, recentSales, payouts] = await Promise.all([
      this.payoutAccounts.current(userId), this.repo.totals(userId, now), this.repo.authoredItems(userId),
      this.repo.sales(userId, now, 50), this.repo.payouts(userId, 20),
    ]);
    return {
      program: this.program(),
      seller: {
        status: seller.status, sharePct: seller.sharePct, joinedAt: seller.createdAt.toISOString(),
        sales: totals.sales, pendingCents: totals.pendingCents, availableCents: totals.availableCents, paidCents: totals.paidCents,
        connected: account !== null, payoutsEnabled: account?.payoutsEnabled ?? false, items, recentSales, payouts,
      },
    };
  }

  async join(userId: string): Promise<SellerStatusDto> {
    await this.repo.joinSeller(userId, this.settings.sellerSharePct);
    return this.status(userId);
  }

  async saveListing(userId: string, kind: ItemKind, targetId: string, priceCents: number): Promise<SellerStatusDto> {
    const [seller, owns, required, linked, existing] = await Promise.all([
      this.repo.seller(userId), this.repo.ownsSellable(userId, kind, targetId),
      kind === 'lab' ? this.repo.requiredByCertification(targetId) : false,
      kind === 'quiz' ? this.repo.linkedToCommand(targetId) : false, this.repo.productOf(kind, targetId),
    ]);
    const blocker = listingBlocker({
      seller: seller?.status ?? null, ownsPublishedCourse: owns, requiredByCertification: required, linkedToCommand: linked,
      otherSeller: existing !== null && existing.sellerId !== userId, priceCents,
    });
    if (blocker) throw new ConflictException(blocker);
    await this.repo.saveListing(userId, kind, targetId, priceCents);
    return this.status(userId);
  }

  async retire(userId: string, productId: string): Promise<SellerStatusDto> {
    if (!(await this.repo.retire(productId, userId))) throw new NotFoundException('Aucune mise en vente active à retirer.');
    return this.status(userId);
  }

  async connect(userId: string): Promise<RedirectDto> {
    const seller = await this.repo.seller(userId);
    if (!seller) throw new NotFoundException('Acceptez d’abord les conditions de vente.');
    if (seller.status !== 'active') throw new ForbiddenException('Votre compte vendeur n’est pas actif.');
    return this.payoutAccounts.link(userId, '/vendre');
  }

  /** Achat d'un cours ou d'un lab : Stripe Checkout, l'accès s'ouvre au webhook de paiement. */
  async purchase(userId: string, productId: string, withdrawalWaiver: boolean): Promise<RedirectDto> {
    const p = /^[0-9a-f-]{36}$/i.test(productId) ? await this.repo.product(productId) : null;
    if (!p) throw new NotFoundException('Introuvable sur la marketplace.');
    const blocker = purchaseBlocker({
      enabled: this.gateway.enabled, kind: p.kind, status: p.status, sellerActive: p.sellerStatus === 'active', isSeller: p.sellerId === userId,
      hasAccess: await this.repo.hasAccess(p.id, userId), waiver: withdrawalWaiver,
    });
    if (blocker) {
      if (!this.gateway.enabled) throw new ServiceUnavailableException(blocker);
      throw new ConflictException(blocker);
    }
    await this.billing.refuseIfErasing(userId);
    const customerId = await this.billing.customerFor(userId);
    const orderId = await this.repo.createOrder({ productId: p.id, buyerId: userId, sellerId: p.sellerId, amountCents: p.priceCents, currency: p.currency });
    const page = `${webUrl()}/${{ course: 'cours', lab: 'labs', quiz: 'quiz' }[p.kind]}/${encodeURIComponent(p.slug)}`;
    // Même passage par Stripe pour un cours et un lab : la commande dit ce qui a été acheté.
    const { url, sessionId } = await this.gateway.createCourseCheckout({
      customerId, userId, orderId, name: `${{ course: 'Cours', lab: 'Lab', quiz: 'Exercices' }[p.kind]} ${p.title}`, amountCents: p.priceCents, currency: p.currency,
      successUrl: `${page}?achat=ok`, cancelUrl: `${page}?achat=annule`,
    });
    await this.repo.attachCheckout(orderId, sessionId);
    return { url };
  }

  // --- Administration ---------------------------------------------------------------

  adminProducts(): Promise<AdminProductDto[]> {
    return this.repo.adminProducts();
  }

  async review(productId: string, decision: 'publish' | 'reject' | 'retire', note: string | null, adminId: string): Promise<void> {
    if (!(await this.repo.review(productId, decision, note, adminId))) {
      throw new ConflictException('Cette mise en vente n’est pas dans un état qui le permet.');
    }
  }

  async sellers(now = new Date()): Promise<AdminSellerDto[]> {
    return (await this.repo.sellers(now)).map((s) => ({
      userId: s.userId, name: s.name, email: s.email, status: s.status, sharePct: s.sharePct, joinedAt: s.createdAt.toISOString(),
      sales: s.sales, pendingCents: s.pendingCents, availableCents: s.availableCents, paidCents: s.paidCents,
      payoutsEnabled: s.payoutsEnabled, payoutInProgress: s.payoutInProgress,
    }));
  }

  async updateSeller(userId: string, patch: AdminSellerUpdateInput, adminId: string): Promise<void> {
    if (!(await this.repo.updateSeller(userId, patch, adminId))) throw new NotFoundException('Vendeur introuvable ou fermé.');
  }

  async gift(productId: string, email: string, adminId: string): Promise<void> {
    const done = await this.repo.gift(productId, email, adminId);
    if (done === null) throw new NotFoundException('Aucun compte à cette adresse.');
    if (!done) throw new ConflictException('Cette personne y a déjà accès.');
  }

  salesReport(year: number): Promise<SalesReportRowDto[]> {
    return this.repo.salesReport(year);
  }

  /** Verse au vendeur ses gains versables ; un versement resté en cours se reprend sans double paiement. */
  async payout(sellerId: string, adminId: string, now = new Date()): Promise<{ amountCents: number }> {
    const seller = await this.repo.seller(sellerId);
    if (!seller) throw new NotFoundException();
    const [account, totals] = await Promise.all([this.payoutAccounts.current(sellerId), this.repo.totals(sellerId, now)]);
    const blocker = totals.payoutInProgress && account ? null : sellerPayoutBlocker({
      enabled: this.gateway.enabled, status: seller.status, payoutsEnabled: account?.payoutsEnabled ?? false,
      availableCents: totals.availableCents, minPayoutCents: this.settings.minPayoutCents,
    });
    if (blocker) throw new ConflictException(blocker);
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert.');
    const started = await this.repo.startPayout(sellerId, now, adminId);
    if (!started) throw new ConflictException('Rien à verser.');
    try {
      const transferId = await this.gateway.transfer({ accountId: account!.accountId, amountCents: started.amountCents, currency: started.currency, payoutId: started.payoutId });
      await this.repo.completePayout(started.payoutId, transferId);
      return { amountCents: started.amountCents };
    } catch (err) {
      const message = (err as Error).message;
      if (isDefiniteRefusal(err)) {
        this.logger.error(`Versement vendeur ${started.payoutId} refusé par Stripe : ${message}`);
        await this.repo.failPayout(started.payoutId, message);
        throw new ConflictException(`Stripe a refusé le virement : ${message}`);
      }
      this.logger.error(`Versement vendeur ${started.payoutId} sans réponse de Stripe : ${message}`);
      throw new ServiceUnavailableException('Stripe n’a pas répondu : le versement reste en cours, relancez « Verser » pour le reprendre sans risque de double paiement.');
    }
  }
}
