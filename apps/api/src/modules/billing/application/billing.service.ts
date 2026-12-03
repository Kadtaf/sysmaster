import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import {
  LIMITED_PLANS, ONLINE_SEAT_MAX, SEAT_PLAN_BY_KIND, type PlanLimitsInput,
  type BillingCatalogDto, type BillingStatusDto, type BuySeatsInput, type CheckoutInput, type ExtendLicenceInput, type LicenceOfferDto,
  type PlanUsageDto, type RedirectDto, type SeatOfferDto, type AdminCouponDto, type CouponCheckDto, type CouponCreateInput, type CouponUpdateInput, type CouponUse,
} from '@sysmaster/contracts';
import { couponBlocker, discounted, normalizeCode, stripeCouponId, type Coupon } from '../domain/coupons';
import {
  aiDailyCap, aiDiagnosticBlocker, aiQuestionsPerDay, certificationDiscountPct, checkoutBlocker, effectivePlan, examPaymentRequired, examPrice,
  labBlocker, monthStart, parseTrialDays, planLimits, trialDaysFor, type PlanLimits,
} from '../domain/billing';
import { webUrl } from '../../../shared/web/web-url';
import { proratedSeatPrice, remainingDays, renewedEnd, seatAmount, seatPurchaseBlocker, type SeatAction } from '../domain/seats';
import { BillingRepository, InvalidWebhookError, PaymentGateway, type PlanRow } from './ports';


/** Ce qui reste à faire chez Stripe pour un compte effacé. */
export interface BillingClosure {
  subscriptions: string[];
  refunds: string[];
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  /** Essai gratuit du premier abonnement (TRIAL_DAYS, 7 par défaut). */
  private readonly trialDays = parseTrialDays(process.env.TRIAL_DAYS);

  constructor(
    private readonly repo: BillingRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  get enabled() {
    return this.gateway.enabled;
  }

  async catalog(): Promise<BillingCatalogDto> {
    const plans = await this.repo.plans();
    return {
      enabled: this.gateway.enabled,
      seatOffers: this.gateway.enabled ? this.seatOffers(plans) : [],
      onlineSeatMax: ONLINE_SEAT_MAX,
      trialDays: this.gateway.enabled ? this.trialDays : 0,
      plans: plans.map((p) => ({
        code: p.code,
        name: p.name,
        priceCents: p.priceCents,
        currency: p.currency,
        interval: p.interval,
        perSeat: p.perSeat,
        aiQuestionsPerDay: aiQuestionsPerDay(p.features),
        certificationDiscountPct: certificationDiscountPct(p.features),
        features: p.features,
        purchasable: this.gateway.enabled && (p.perSeat ? p.priceCents !== null : this.gateway.priceFor(p.code) !== null),
      })),
    };
  }

  private seatOffers(plans: PlanRow[]): SeatOfferDto[] {
    return Object.entries(SEAT_PLAN_BY_KIND).flatMap(([kind, code]) => {
      const p = plans.find((x) => x.code === code && x.perSeat && x.priceCents !== null);
      return p ? [{ kind: kind as SeatOfferDto['kind'], plan: p.code, name: p.name, unitPriceCents: p.priceCents!, currency: p.currency }] : [];
    });
  }

  /** Prix en ligne d'un siège pour ce type d'organisation ; null : devis seulement. */
  private async seatOffer(kind: SeatOfferDto['kind']): Promise<SeatOfferDto | null> {
    if (!this.gateway.enabled) return null;
    return this.seatOffers(await this.repo.plans()).find((o) => o.kind === kind) ?? null;
  }

  /** Ce qu'un gestionnaire peut acheter pour son organisation (droits vérifiés par l'appelant). */
  async licenceOffer(orgId: string, now = new Date()): Promise<LicenceOfferDto> {
    const lic = await this.repo.licence(orgId);
    if (!lic) throw new NotFoundException();
    const offer = await this.seatOffer(lic.kind);
    const active = Boolean(lic.endsAt && lic.endsAt > now && (!lic.startsAt || lic.startsAt <= now));
    const days = remainingDays(lic.endsAt, now);
    return {
      purchasable: offer !== null,
      unitPriceCents: offer?.unitPriceCents ?? null,
      currency: offer?.currency ?? 'EUR',
      maxSeats: ONLINE_SEAT_MAX,
      renew: { newEndsAt: renewedEnd(lic.endsAt, now).toISOString(), minSeats: Math.max(1, lic.used) },
      addSeats: offer && active ? { remainingDays: days, pricePerSeatCents: proratedSeatPrice(offer.unitPriceCents, days) } : null,
    };
  }

  /** Nouvelle organisation achetée en ligne : l'acheteur en sera propriétaire une fois le paiement confirmé. */
  buySeats(userId: string, input: BuySeatsInput): Promise<RedirectDto> {
    return this.seatCheckout(userId, { action: 'new', kind: input.kind, name: input.name, seats: input.seats, orgId: null, used: 0, endsAt: null, active: false });
  }

  /** Renouvellement ou ajout de sièges pour une organisation existante (droits vérifiés par l'appelant). */
  async extendLicence(userId: string, orgId: string, input: ExtendLicenceInput, now = new Date()): Promise<RedirectDto> {
    const lic = await this.repo.licence(orgId);
    if (!lic) throw new NotFoundException();
    const active = Boolean(lic.endsAt && lic.endsAt > now && (!lic.startsAt || lic.startsAt <= now));
    return this.seatCheckout(userId, { action: input.action, kind: lic.kind, name: lic.name, seats: input.seats, orgId, used: lic.used, endsAt: lic.endsAt, active }, now);
  }

  private async seatCheckout(userId: string, o: {
    action: SeatAction; kind: SeatOfferDto['kind']; name: string; seats: number; orgId: string | null; used: number; endsAt: Date | null; active: boolean;
  }, now = new Date()): Promise<RedirectDto> {
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert : demandez un devis.');
    const offer = await this.seatOffer(o.kind);
    if (!offer) throw new ConflictException('Ce type de licence se vend sur devis : contactez-nous.');
    const blocker = seatPurchaseBlocker({ action: o.action, seats: o.seats, used: o.used, licenceActive: o.active, maxSeats: ONLINE_SEAT_MAX });
    if (blocker) throw new ConflictException(blocker);
    await this.refuseIfErasing(userId);
    const unit = o.action === 'add_seats' ? proratedSeatPrice(offer.unitPriceCents, remainingDays(o.endsAt, now)) : offer.unitPriceCents;
    const amountCents = seatAmount({ action: o.action, seats: o.seats, unitPriceCents: offer.unitPriceCents, endsAt: o.endsAt, now });
    const customerId = await this.customerFor(userId);
    const purchaseId = await this.repo.createSeatPurchase({
      buyerId: userId, organizationId: o.orgId, action: o.action, kind: o.kind, name: o.name, plan: offer.plan,
      seats: o.seats, unitPriceCents: unit, amountCents, currency: offer.currency,
    });
    const base = webUrl();
    const page = o.orgId ? `${base}/organisation/${o.orgId}` : `${base}/organisation`;
    const label = o.action === 'add_seats'
      ? `${offer.name} : siège supplémentaire jusqu’au ${o.endsAt!.toLocaleDateString('fr-FR')}`
      : `${offer.name} : siège pour 12 mois`;
    const { url, sessionId } = await this.gateway.createSeatCheckout({
      customerId, userId, purchaseId, name: `${label} (${o.name})`, quantity: o.seats, unitAmountCents: unit, currency: offer.currency,
      successUrl: `${page}?paiement=ok`, cancelUrl: o.orgId ? `${page}?paiement=annule` : `${base}/organisation/acheter?paiement=annule`,
    });
    await this.repo.attachSeatCheckout(purchaseId, sessionId);
    return { url };
  }

  async setPlanLimits(plan: string, limits: PlanLimitsInput, adminId: string): Promise<void> {
    if (!(LIMITED_PLANS as readonly string[]).includes(plan)) throw new NotFoundException('Offre inconnue : seules Gratuite, Premium et Pro ont des plafonds.');
    if (!(await this.repo.setPlanLimits(plan, limits, adminId))) throw new NotFoundException('Offre inconnue.');
  }

  async setSeatPrice(plan: string, priceCents: number | null, adminId: string): Promise<void> {
    if (!(await this.repo.setSeatPrice(plan, priceCents, adminId))) throw new NotFoundException('Offre par siège inconnue.');
  }

  /** Offre qui s'applique, siège d'organisation compris. */
  async planOf(userId: string): Promise<string> {
    const [subs, seat] = await Promise.all([this.repo.subscriptions(userId), this.repo.seatLicence(userId)]);
    return effectivePlan(subs, seat?.plan ?? null);
  }

  async status(userId: string): Promise<BillingStatusDto> {
    const [subs, customer, invoices, seat] = await Promise.all([
      this.repo.subscriptions(userId), this.repo.customerId(userId), this.repo.invoices(userId, 24), this.repo.seatLicence(userId),
    ]);
    const current = subs[0] ?? null;
    return {
      enabled: this.gateway.enabled,
      plan: effectivePlan(subs, seat?.plan ?? null),
      licence: seat && { organization: seat.organization, plan: seat.plan, endsAt: seat.endsAt?.toISOString() ?? null },
      subscription: current && {
        plan: current.plan,
        status: current.status,
        currentPeriodEnd: current.currentPeriodEnd?.toISOString() ?? null,
        cancelAtPeriodEnd: current.cancelAtPeriodEnd,
      },
      canManage: this.gateway.enabled && customer !== null,
      invoices,
      usage: await this.usage(userId),
      trialDays: this.gateway.enabled ? trialDaysFor(this.trialDays, subs) : 0,
    };
  }

  /**
   * Plafonds d'usage de l'offre de la personne, ou null tant que le paiement est fermé : comme pour
   * le quota IA, on ne restreint pas l'offre gratuite avant de permettre d'en sortir.
   */
  async limits(userId: string): Promise<PlanLimits | null> {
    if (!this.gateway.enabled) return null;
    return planLimits(await this.repo.features(await this.planOf(userId)));
  }

  private async usage(userId: string, now = new Date()): Promise<PlanUsageDto | null> {
    const limits = await this.limits(userId);
    if (!limits) return null;
    const since = monthStart(now);
    const [minutes, diagnostics] = await Promise.all([this.repo.labMinutesSince(userId, since), this.repo.aiDiagnosticsSince(userId, since)]);
    return {
      periodStart: since.toISOString(),
      aiDiagnostics: { used: diagnostics, limit: limits.aiDiagnosticsPerMonth },
      labHours: { used: Math.round(minutes / 6) / 10, limit: limits.labHoursPerMonth },
      labCategories: limits.labCategories,
    };
  }

  /** Avant d'ouvrir une nouvelle session de lab : catégorie incluse et heures du mois restantes (402 sinon). */
  async assertLabAllowed(userId: string, category: string, now = new Date()): Promise<void> {
    const limits = await this.limits(userId);
    if (!limits) return;
    const usedMinutes = limits.labHoursPerMonth === null ? 0 : await this.repo.labMinutesSince(userId, monthStart(now));
    const blocker = labBlocker(limits, { category, usedMinutes });
    if (blocker) throw new HttpException({ message: blocker, upgrade: '/tarifs' }, HttpStatus.PAYMENT_REQUIRED);
  }

  /** Pourquoi une lecture par l'IA de plus est refusée ce mois-ci (plafond de l'offre), ou null. */
  async aiDiagnosticBlocker(userId: string, now = new Date()): Promise<string | null> {
    const limits = await this.limits(userId);
    if (!limits || limits.aiDiagnosticsPerMonth === null) return null;
    return aiDiagnosticBlocker(limits, await this.repo.aiDiagnosticsSince(userId, monthStart(now)));
  }

  /**
   * Plafond quotidien de questions à l'IA donné par l'offre, ou null tant que le paiement n'est pas
   * ouvert : on ne restreint pas l'offre gratuite avant de permettre d'en sortir.
   */
  async aiDailyCap(userId: string): Promise<number | null> {
    if (!this.gateway.enabled) return null;
    return aiDailyCap(await this.repo.features(await this.planOf(userId)));
  }

  async checkout(userId: string, input: CheckoutInput): Promise<RedirectDto> {
    const priceId = this.gateway.priceFor(input.plan);
    const history = await this.repo.subscriptions(userId);
    const blocker = checkoutBlocker({ enabled: this.gateway.enabled, priceId, open: history });
    if (blocker) throw this.gateway.enabled ? new ConflictException(blocker) : new ServiceUnavailableException(blocker);
    await this.refuseIfErasing(userId);
    const coupon = input.couponCode ? await this.usableCoupon(userId, input.couponCode, 'subscription') : null;
    const customerId = await this.customerFor(userId);
    const base = webUrl();
    const url = await this.gateway.createCheckout({
      customerId,
      priceId: priceId!,
      userId,
      successUrl: `${base}/abonnement?paiement=ok`,
      cancelUrl: `${base}/tarifs?paiement=annule`,
      trialDays: trialDaysFor(this.trialDays, history),
      ...(coupon ? { coupon: { id: coupon.id, stripeCouponId: await this.stripeCoupon(coupon) } } : {}),
    });
    return { url };
  }

  async portal(userId: string): Promise<RedirectDto> {
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert.');
    const customerId = await this.repo.customerId(userId);
    if (!customerId) throw new NotFoundException('Aucun abonnement à gérer.');
    return { url: await this.gateway.createPortal(customerId, `${webUrl()}/abonnement`) };
  }

  async webhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<{ received: true; duplicate: boolean }> {
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Paiement désactivé.');
    if (!rawBody) throw new BadRequestException('Corps de requête manquant.');
    let verified;
    try {
      verified = this.gateway.verifyWebhook(rawBody, signature);
    } catch (err) {
      if (err instanceof InvalidWebhookError) {
        this.logger.warn(`Webhook Stripe refusé : ${err.message}`);
        throw new BadRequestException('Signature invalide.');
      }
      throw err;
    }
    const applied = await this.repo.applyEvent(verified, (price) => this.gateway.planForPrice(price));
    return { received: true, duplicate: !applied };
  }

  /** Prix d'un examen pour cette personne (remise de son offre) et s'il doit être payé avant de commencer. */
  async examOffer(userId: string | null, listPriceCents: number): Promise<{ required: boolean; discountPct: number; amountCents: number }> {
    const discountPct = userId && this.gateway.enabled ? certificationDiscountPct(await this.repo.features(await this.planOf(userId))) : 0;
    const amountCents = examPrice(listPriceCents, discountPct);
    return { required: examPaymentRequired(this.gateway.enabled, amountCents), discountPct, amountCents };
  }

  /** Ce qu'il faut pour afficher le prix des examens à une personne : paiement ouvert, remise, tentatives déjà payées. */
  async examContext(userId: string | null): Promise<{ enabled: boolean; discountPct: number; credits: Set<string> }> {
    if (!this.gateway.enabled || !userId) return { enabled: this.gateway.enabled, discountPct: 0, credits: new Set() };
    const [plan, credits] = await Promise.all([this.planOf(userId), this.repo.examCredits(userId)]);
    return { enabled: true, discountPct: certificationDiscountPct(await this.repo.features(plan)), credits };
  }

  async purchaseExam(userId: string, exam: { code: string; title: string; listPriceCents: number }, couponCode?: string): Promise<RedirectDto> {
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert : l’examen est accessible sans paiement.');
    const offer = await this.examOffer(userId, exam.listPriceCents);
    if (!offer.required) throw new ConflictException('Cet examen est gratuit : aucun paiement nécessaire.');
    await this.refuseIfErasing(userId);
    if (await this.repo.hasUnusedExamPurchase(userId, exam.code)) throw new ConflictException('Vous avez déjà payé une tentative pour cet examen : vous pouvez le commencer.');
    const coupon = couponCode ? await this.usableCoupon(userId, couponCode, 'exam') : null;
    // Le code promo s'ajoute à la remise de l'offre. À 100 % : examen offert, sans passer par Stripe.
    const amountCents = coupon ? discounted(offer.amountCents, coupon.percentOff) : offer.amountCents;
    const base = webUrl();
    const page = `${base}/certifications/${encodeURIComponent(exam.code)}`;
    const purchase = {
      userId, code: exam.code, listPriceCents: exam.listPriceCents, discountPct: offer.discountPct, amountCents, currency: 'EUR',
      couponId: coupon?.id ?? null, couponPct: coupon?.percentOff ?? 0,
    };
    if (amountCents === 0) {
      await this.repo.createExamPurchase({ ...purchase, free: true });
      return { url: `${page}?paiement=offert` };
    }
    const customerId = await this.customerFor(userId);
    const purchaseId = await this.repo.createExamPurchase(purchase);
    const { url, sessionId } = await this.gateway.createExamCheckout({
      customerId, userId, purchaseId, name: `Examen de certification ${exam.title}`, amountCents, currency: 'EUR',
      successUrl: `${page}?paiement=ok`, cancelUrl: `${page}?paiement=annule`,
    });
    await this.repo.attachCheckout(purchaseId, sessionId);
    return { url };
  }

  /**
   * À l'ouverture d'un examen : consomme une tentative payée si l'examen se paie (402 sinon).
   * Renvoie l'achat consommé, à relier à la session ou à rendre si l'ouverture échoue.
   */
  async consumeExam(userId: string, code: string, listPriceCents: number): Promise<string | null> {
    const offer = await this.examOffer(userId, listPriceCents);
    if (!offer.required) return null;
    const purchase = await this.repo.consumeExamPurchase(userId, code);
    if (!purchase) {
      throw new HttpException({ message: 'Cet examen se paie avant de commencer.', amountCents: offer.amountCents }, HttpStatus.PAYMENT_REQUIRED);
    }
    return purchase;
  }

  releaseExam(purchaseId: string) {
    return this.repo.releaseExamPurchase(purchaseId);
  }

  linkExamSession(purchaseId: string, examSessionId: string) {
    return this.repo.linkExamSession(purchaseId, examSessionId);
  }

  /**
   * Effacement du compte (RGPD) : résilie tout de suite ses abonnements Stripe et rembourse les
   * tentatives d'examen payées mais pas utilisées. Renvoie ce qui n'a pas pu être fait (Stripe
   * injoignable, paiement fermé), à reprendre avec `finishClosure`.
   * Factures et achats restent : ce sont des pièces comptables (docs/08 §8).
   */
  async closeForErasure(userId: string): Promise<BillingClosure> {
    const [subscriptions, refunds] = await Promise.all([this.repo.openSubscriptionIds(userId), this.repo.unusedExamPayments(userId)]);
    return this.finishClosure({ subscriptions, refunds });
  }

  async finishClosure(todo: BillingClosure): Promise<BillingClosure> {
    return {
      subscriptions: await this.each(todo.subscriptions, 'Résiliation de l’abonnement', (id) => this.gateway.cancelSubscriptionNow(id)),
      refunds: await this.each(todo.refunds, 'Remboursement du paiement', async (pi) => {
        await this.gateway.refundPayment(pi);
        await this.repo.markExamRefunded(pi);
      }),
    };
  }

  /** Applique `fn` à chaque identifiant ; renvoie ceux pour lesquels Stripe a échoué. */
  private async each(ids: string[], what: string, fn: (id: string) => Promise<void>): Promise<string[]> {
    if (!ids.length) return [];
    if (!this.gateway.enabled) return ids;
    const left: string[] = [];
    for (const id of ids) {
      try {
        await fn(id);
      } catch (err) {
        this.logger.error(`${what} ${id} impossible : ${(err as Error).message}`);
        left.push(id);
      }
    }
    return left;
  }

  /** Vérifie un code promo pour cette personne et cet usage (sans le consommer). */
  async checkCoupon(userId: string, rawCode: string, use: CouponUse): Promise<CouponCheckDto> {
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert.');
    const c = await this.usableCoupon(userId, rawCode, use);
    return { code: c.code, percentOff: c.percentOff, appliesTo: c.appliesTo, subscriptionMonths: c.subscriptionMonths };
  }

  private async usableCoupon(userId: string, rawCode: string, use: CouponUse, now = new Date()): Promise<Coupon> {
    const code = normalizeCode(rawCode);
    const coupon = code ? await this.repo.findCoupon(code) : null;
    const blocker = couponBlocker(coupon, use, { now, alreadyUsed: coupon ? await this.repo.couponUsedBy(coupon.id, userId) : false });
    if (blocker) throw new ConflictException(blocker);
    return coupon!;
  }

  /** Remise Stripe du code, créée au premier usage pour un abonnement. */
  private async stripeCoupon(c: Coupon): Promise<string> {
    const known = await this.repo.stripeCouponIdOf(c.id);
    if (known) return known;
    const id = stripeCouponId(c.code);
    await this.gateway.ensureCoupon({ stripeCouponId: id, code: c.code, percentOff: c.percentOff, months: c.subscriptionMonths });
    await this.repo.setStripeCouponId(c.id, id);
    return id;
  }

  async coupons(): Promise<AdminCouponDto[]> {
    return (await this.repo.coupons()).map((c) => ({
      id: c.id, code: c.code, percentOff: c.percentOff, appliesTo: c.appliesTo, subscriptionMonths: c.subscriptionMonths,
      active: c.active, expiresAt: c.expiresAt?.toISOString() ?? null, maxRedemptions: c.maxRedemptions, redemptions: c.redemptions,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async createCoupon(input: CouponCreateInput, adminId: string): Promise<AdminCouponDto> {
    const id = await this.repo.createCoupon({
      code: input.code, percentOff: input.percentOff, appliesTo: [...new Set(input.appliesTo)], subscriptionMonths: input.subscriptionMonths,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null, maxRedemptions: input.maxRedemptions,
    }, adminId);
    if (!id) throw new ConflictException('Ce code existe déjà.');
    return (await this.coupons()).find((c) => c.id === id)!;
  }

  async updateCoupon(id: string, input: CouponUpdateInput, adminId: string): Promise<AdminCouponDto> {
    const patch = {
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null } : {}),
      ...(input.maxRedemptions !== undefined ? { maxRedemptions: input.maxRedemptions } : {}),
    };
    if (!(await this.repo.updateCoupon(id, patch, adminId))) throw new NotFoundException('Code promo introuvable.');
    return (await this.coupons()).find((c) => c.id === id)!;
  }

  /** Refuse un nouveau paiement tant qu’une suppression de compte est demandée. */
  async refuseIfErasing(userId: string) {
    if (await this.repo.erasureScheduled(userId)) {
      throw new ConflictException('La suppression de votre compte est demandée : annulez-la depuis Mon compte avant de payer.');
    }
  }

  /** Client Stripe de la personne, créé au premier paiement. */
  async customerFor(userId: string): Promise<string> {
    const existing = await this.repo.customerId(userId);
    if (existing) return existing;
    return this.repo.linkCustomer(userId, await this.gateway.createCustomer(userId));
  }
}
