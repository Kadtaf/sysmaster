import { randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { affiliateSettings, availableAt, commissionCents, withinCommissionPeriod } from '../domain/affiliation';
import { marketplaceSettings, sellerCents } from '../domain/marketplace';
import type { BillingInvoiceDto, SubscriptionStatus } from '@sysmaster/contracts';
import { Database } from '../../../shared/database.module';
import { isStale } from '../domain/billing';
import type { Coupon } from '../domain/coupons';
import { LICENCE_MONTHS } from '../domain/seats';
import {
  BillingEvent, BillingRepository, LicenceSnapshot, NewSeatPurchase, PlanRow, SeatLicence, StoredSubscription, VerifiedEvent,
} from '../application/ports';

const SEATS_USED = `(SELECT count(*) FROM iam.memberships m WHERE m.organization_id = o.id)
  + (SELECT count(*) FROM iam.organization_invitations i
      WHERE i.organization_id = o.id AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now())`;

/** Identifiant lisible et unique d'une organisation créée par un achat en ligne. */
export function slugFor(name: string, suffix: string): string {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '');
  return `${base || 'organisation'}-${suffix}`;
}

@Injectable()
export class PgBillingRepository extends BillingRepository {
  private readonly logger = new Logger(PgBillingRepository.name);

  private readonly affiliate = affiliateSettings();
  private readonly marketplace = marketplaceSettings();

  constructor(private readonly db: Database) {
    super();
  }

  async plans(): Promise<PlanRow[]> {
    const { rows } = await this.db.query<{
      code: string; name: string; price_cents: number | null; currency: string; interval: 'month' | 'year' | null; per_seat: boolean; features: Record<string, unknown>;
    }>(
      `SELECT code, name, price_cents, currency, interval, per_seat, features FROM billing.plans
        WHERE is_public ORDER BY price_cents IS NULL, price_cents, code`,
    );
    return rows.map((r) => ({ code: r.code, name: r.name, priceCents: r.price_cents, currency: r.currency, interval: r.interval, perSeat: r.per_seat, features: r.features }));
  }

  async licence(orgId: string): Promise<LicenceSnapshot | null> {
    const { rows } = await this.db.query<{
      id: string; name: string; kind: LicenceSnapshot['kind']; seats: number; used: string; licence_starts_at: Date | null; licence_ends_at: Date | null;
    }>(
      `SELECT o.id, o.name, o.kind, o.seats, ${SEATS_USED} AS used, o.licence_starts_at, o.licence_ends_at
         FROM iam.organizations o WHERE o.id = $1`,
      [orgId],
    );
    const o = rows[0];
    return o ? { id: o.id, name: o.name, kind: o.kind, seats: o.seats, used: Number(o.used), startsAt: o.licence_starts_at, endsAt: o.licence_ends_at } : null;
  }

  async createSeatPurchase(p: NewSeatPurchase): Promise<string> {
    const { rows } = await this.db.query<{ id: string }>(
      `INSERT INTO billing.seat_purchases
         (buyer_id, organization_id, action, organization_kind, organization_name, plan_code, seats, unit_price_cents, amount_cents, currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [p.buyerId, p.organizationId, p.action, p.kind, p.name, p.plan, p.seats, p.unitPriceCents, p.amountCents, p.currency],
    );
    return rows[0]!.id;
  }

  async attachSeatCheckout(purchaseId: string, checkoutSessionId: string): Promise<void> {
    await this.db.query(`UPDATE billing.seat_purchases SET stripe_checkout_session_id = $2 WHERE id = $1`, [purchaseId, checkoutSessionId]);
  }

  async setSeatPrice(plan: string, priceCents: number | null, adminId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ price_cents: number | null }>(
        `SELECT price_cents FROM billing.plans WHERE code = $1 AND per_seat FOR UPDATE`, [plan],
      );
      if (!rows[0]) return false;
      await tx.query(`UPDATE billing.plans SET price_cents = $2, currency = 'EUR', interval = 'year' WHERE code = $1`, [plan, priceCents]);
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'billing.seat_price', 'plan', $2, $3)`,
        [adminId, plan, JSON.stringify({ before: rows[0].price_cents, after: priceCents })],
      );
      return true;
    });
  }

  async features(plan: string): Promise<Record<string, unknown>> {
    const { rows } = await this.db.query<{ features: Record<string, unknown> }>(`SELECT features FROM billing.plans WHERE code = $1`, [plan]);
    return rows[0]?.features ?? {};
  }

  async setPlanLimits(plan: string, limits: Record<string, unknown>, adminId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ features: Record<string, unknown> }>(`SELECT features FROM billing.plans WHERE code = $1 FOR UPDATE`, [plan]);
      if (!rows[0]) return false;
      const before = Object.fromEntries(Object.keys(limits).map((k) => [k, rows[0].features[k] ?? null]));
      await tx.query(`UPDATE billing.plans SET features = features || $2::jsonb WHERE code = $1`, [plan, JSON.stringify(limits)]);
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'billing.plan_limits', 'plan', $2, $3)`,
        [adminId, plan, JSON.stringify({ before, after: limits })],
      );
      return true;
    });
  }

  async labMinutesSince(userId: string, since: Date): Promise<number> {
    const { rows } = await this.db.query<{ minutes: number }>(
      `SELECT coalesce(sum(extract(epoch FROM least(coalesce(ended_at, now()), expires_at, now()) - started_at)), 0) / 60 AS minutes
         FROM labs.instances i WHERE user_id = $1 AND started_at >= $2
          -- Un lab acheté sur la marketplace est payé à part : il n'entame pas les heures de l'offre.
          AND NOT EXISTS (SELECT 1 FROM billing.marketplace_products p WHERE p.lab_id = i.template_id AND p.status IN ('published', 'retired'))`,
      [userId, since],
    );
    return Math.max(0, Math.floor(Number(rows[0].minutes)));
  }

  async aiDiagnosticsSince(userId: string, since: Date): Promise<number> {
    // Une panne du service IA (outcome « error ») ne compte pas : rien n'a été lu.
    const { rows } = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ai.agent_runs
        WHERE user_id = $1 AND created_at >= $2 AND agent_code IN ('symptom_extractor', 'screenshot_reader') AND outcome <> 'error'`,
      [userId, since],
    );
    return rows[0].n;
  }

  async customerId(userId: string): Promise<string | null> {
    const { rows } = await this.db.query<{ stripe_customer_id: string }>(`SELECT stripe_customer_id FROM billing.customers WHERE user_id = $1`, [userId]);
    return rows[0]?.stripe_customer_id ?? null;
  }

  async linkCustomer(userId: string, customerId: string): Promise<string> {
    const { rows } = await this.db.query<{ stripe_customer_id: string }>(
      `INSERT INTO billing.customers (user_id, stripe_customer_id) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
       RETURNING stripe_customer_id`,
      [userId, customerId],
    );
    return rows[0].stripe_customer_id;
  }

  async subscriptions(userId: string): Promise<StoredSubscription[]> {
    const { rows } = await this.db.query<{
      stripe_subscription_id: string; plan_code: string; status: SubscriptionStatus; current_period_end: Date | null; cancel_at_period_end: boolean;
    }>(
      `SELECT s.stripe_subscription_id, s.plan_code, s.status, s.current_period_end, s.cancel_at_period_end
         FROM billing.subscriptions s JOIN billing.customers c ON c.id = s.customer_id
        WHERE c.user_id = $1 ORDER BY s.created_at DESC`,
      [userId],
    );
    return rows.map((r) => ({
      stripeSubscriptionId: r.stripe_subscription_id, plan: r.plan_code, status: r.status, currentPeriodEnd: r.current_period_end, cancelAtPeriodEnd: r.cancel_at_period_end,
    }));
  }

  async seatLicence(userId: string): Promise<SeatLicence | null> {
    const { rows } = await this.db.query<{ seat_plan: string; name: string; licence_ends_at: Date | null }>(
      `SELECT o.seat_plan, o.name, o.licence_ends_at
         FROM iam.memberships m JOIN iam.organizations o ON o.id = m.organization_id
        WHERE m.user_id = $1
          AND (o.licence_starts_at IS NULL OR o.licence_starts_at <= now())
          AND o.licence_ends_at > now()
        ORDER BY (o.seat_plan = 'pro') DESC, o.licence_ends_at DESC
        LIMIT 1`,
      [userId],
    );
    const r = rows[0];
    return r ? { plan: r.seat_plan, organization: r.name, endsAt: r.licence_ends_at } : null;
  }

  async invoices(userId: string, limit: number): Promise<BillingInvoiceDto[]> {
    const { rows } = await this.db.query<{ amount_cents: number; currency: string; status: string; issued_at: Date; hosted_url: string | null; pdf_url: string | null }>(
      `SELECT i.amount_cents, i.currency, i.status, i.issued_at, i.hosted_url, i.pdf_url
         FROM billing.invoices i JOIN billing.customers c ON c.id = i.customer_id
        WHERE c.user_id = $1 AND i.status <> 'draft' ORDER BY i.issued_at DESC LIMIT $2`,
      [userId, limit],
    );
    return rows.map((r) => ({ amountCents: r.amount_cents, currency: r.currency, status: r.status, issuedAt: r.issued_at.toISOString(), url: r.hosted_url ?? r.pdf_url }));
  }

  async openSubscriptionIds(userId: string): Promise<string[]> {
    const { rows } = await this.db.query<{ stripe_subscription_id: string }>(
      `SELECT s.stripe_subscription_id FROM billing.subscriptions s JOIN billing.customers c ON c.id = s.customer_id
        WHERE c.user_id = $1 AND s.stripe_subscription_id IS NOT NULL AND s.status NOT IN ('canceled', 'incomplete_expired')
        ORDER BY s.created_at`,
      [userId],
    );
    return rows.map((r) => r.stripe_subscription_id);
  }

  async unusedExamPayments(userId: string): Promise<string[]> {
    const { rows } = await this.db.query<{ pi: string }>(
      `SELECT stripe_payment_intent_id AS pi FROM billing.exam_purchases
        WHERE user_id = $1 AND status = 'paid' AND stripe_payment_intent_id IS NOT NULL ORDER BY created_at`,
      [userId],
    );
    return rows.map((r) => r.pi);
  }

  async markExamRefunded(paymentIntentId: string): Promise<void> {
    await this.db.query(`UPDATE billing.exam_purchases SET status = 'refunded' WHERE stripe_payment_intent_id = $1 AND status = 'paid'`, [paymentIntentId]);
  }

  async erasureScheduled(userId: string): Promise<boolean> {
    const { rows } = await this.db.query(`SELECT 1 FROM iam.users WHERE id = $1 AND (deletion_requested_at IS NOT NULL OR status = 'deleted')`, [userId]);
    return rows.length > 0;
  }

  async createExamPurchase(p: {
    userId: string; code: string; listPriceCents: number; discountPct: number; amountCents: number; currency: string;
    couponId?: string | null; couponPct?: number; free?: boolean;
  }): Promise<string> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `INSERT INTO billing.exam_purchases (user_id, certification_code, list_price_cents, discount_pct, amount_cents, currency,
                                             coupon_id, coupon_pct, status, paid_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $9 THEN 'paid' ELSE 'pending' END, CASE WHEN $9 THEN now() END) RETURNING id`,
        [p.userId, p.code, p.listPriceCents, p.discountPct, p.amountCents, p.currency, p.couponId ?? null, p.couponPct ?? 0, p.free === true],
      );
      if (p.free && p.couponId) await this.redeem(tx, p.couponId, p.userId, 'exam');
      return rows[0].id;
    });
  }

  private async redeem(tx: PoolClient, couponId: string, userId: string, kind: 'subscription' | 'exam') {
    await tx.query(
      `INSERT INTO billing.coupon_redemptions (coupon_id, user_id, kind) SELECT $1, $2, $3
        WHERE EXISTS (SELECT 1 FROM billing.coupons WHERE id = $1) ON CONFLICT DO NOTHING`,
      [couponId, userId, kind],
    );
  }

  private static readonly COUPON = `SELECT c.*, (SELECT count(*)::int FROM billing.coupon_redemptions r WHERE r.coupon_id = c.id) AS redemptions
                                      FROM billing.coupons c`;

  private static toCoupon(r: Record<string, any>): Coupon & { createdAt: Date } {
    return {
      id: r.id, code: r.code, percentOff: r.percent_off, appliesTo: r.applies_to, subscriptionMonths: r.subscription_months,
      expiresAt: r.expires_at, maxRedemptions: r.max_redemptions, active: r.active, redemptions: r.redemptions, createdAt: r.created_at,
    };
  }

  async findCoupon(code: string): Promise<Coupon | null> {
    const { rows } = await this.db.query<Record<string, any>>(`${PgBillingRepository.COUPON} WHERE c.code = $1`, [code]);
    return rows[0] ? PgBillingRepository.toCoupon(rows[0]) : null;
  }

  async couponUsedBy(couponId: string, userId: string): Promise<boolean> {
    const { rowCount } = await this.db.query(`SELECT 1 FROM billing.coupon_redemptions WHERE coupon_id = $1 AND user_id = $2`, [couponId, userId]);
    return (rowCount ?? 0) > 0;
  }

  async setStripeCouponId(couponId: string, stripeCouponId: string): Promise<void> {
    await this.db.query(`UPDATE billing.coupons SET stripe_coupon_id = $2 WHERE id = $1`, [couponId, stripeCouponId]);
  }

  async stripeCouponIdOf(couponId: string): Promise<string | null> {
    const { rows } = await this.db.query<{ stripe_coupon_id: string | null }>(`SELECT stripe_coupon_id FROM billing.coupons WHERE id = $1`, [couponId]);
    return rows[0]?.stripe_coupon_id ?? null;
  }

  async coupons(): Promise<(Coupon & { createdAt: Date })[]> {
    const { rows } = await this.db.query<Record<string, any>>(`${PgBillingRepository.COUPON} ORDER BY c.active DESC, c.created_at DESC`);
    return rows.map(PgBillingRepository.toCoupon);
  }

  async createCoupon(c: Omit<Coupon, 'id' | 'redemptions' | 'active'>, adminId: string): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `INSERT INTO billing.coupons (code, percent_off, applies_to, subscription_months, expires_at, max_redemptions, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (code) DO NOTHING RETURNING id`,
        [c.code, c.percentOff, c.appliesTo, c.subscriptionMonths, c.expiresAt, c.maxRedemptions, adminId],
      );
      if (!rows[0]) return null;
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'billing.coupon_created', 'coupon', $2, $3)`,
        [adminId, c.code, JSON.stringify({ percentOff: c.percentOff, appliesTo: c.appliesTo, subscriptionMonths: c.subscriptionMonths })],
      );
      return rows[0].id;
    });
  }

  async updateCoupon(id: string, patch: { active?: boolean; expiresAt?: Date | null; maxRedemptions?: number | null }, adminId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ code: string }>(
        `UPDATE billing.coupons SET
            active = CASE WHEN $2 THEN $3 ELSE active END,
            expires_at = CASE WHEN $4 THEN $5::timestamptz ELSE expires_at END,
            max_redemptions = CASE WHEN $6 THEN $7::int ELSE max_redemptions END
          WHERE id = $1 RETURNING code`,
        [id, patch.active !== undefined, patch.active ?? null, patch.expiresAt !== undefined, patch.expiresAt ?? null,
         patch.maxRedemptions !== undefined, patch.maxRedemptions ?? null],
      );
      if (!rows[0]) return false;
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'billing.coupon_updated', 'coupon', $2, $3)`,
        [adminId, rows[0].code, JSON.stringify(patch)],
      );
      return true;
    });
  }

  async attachCheckout(purchaseId: string, checkoutSessionId: string): Promise<void> {
    await this.db.query(`UPDATE billing.exam_purchases SET stripe_checkout_session_id = $2 WHERE id = $1`, [purchaseId, checkoutSessionId]);
  }

  async hasUnusedExamPurchase(userId: string, code: string): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `SELECT 1 FROM billing.exam_purchases WHERE user_id = $1 AND certification_code = $2 AND status = 'paid' LIMIT 1`,
      [userId, code],
    );
    return Boolean(rowCount);
  }

  async examCredits(userId: string): Promise<Set<string>> {
    const { rows } = await this.db.query<{ certification_code: string }>(
      `SELECT DISTINCT certification_code FROM billing.exam_purchases WHERE user_id = $1 AND status = 'paid'`,
      [userId],
    );
    return new Set(rows.map((r) => r.certification_code));
  }

  async consumeExamPurchase(userId: string, code: string): Promise<string | null> {
    const { rows } = await this.db.query<{ id: string }>(
      `UPDATE billing.exam_purchases SET status = 'consumed', consumed_at = now()
        WHERE id = (SELECT id FROM billing.exam_purchases
                     WHERE user_id = $1 AND certification_code = $2 AND status = 'paid'
                     ORDER BY paid_at LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING id`,
      [userId, code],
    );
    return rows[0]?.id ?? null;
  }

  async releaseExamPurchase(purchaseId: string): Promise<void> {
    await this.db.query(
      `UPDATE billing.exam_purchases SET status = 'paid', consumed_at = NULL WHERE id = $1 AND status = 'consumed' AND exam_session_id IS NULL`,
      [purchaseId],
    );
  }

  async linkExamSession(purchaseId: string, examSessionId: string): Promise<void> {
    await this.db.query(`UPDATE billing.exam_purchases SET exam_session_id = $2 WHERE id = $1`, [purchaseId, examSessionId]);
  }

  applyEvent(e: VerifiedEvent, planForPrice: (priceId: string) => string | null): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      // Idempotence : Stripe renvoie un événement tant qu'il n'a pas reçu 2xx, parfois plusieurs fois.
      const first = await tx.query(
        `INSERT INTO billing.stripe_webhook_events (stripe_event_id, type) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`,
        [e.id, e.type],
      );
      if (!first.rowCount) return false;
      if (e.event) await this.apply(tx, e.event, e.createdAt, planForPrice);
      await tx.query(`UPDATE billing.stripe_webhook_events SET processed_at = now() WHERE stripe_event_id = $1`, [e.id]);
      return true;
    });
  }

  /** Client interne d'un client Stripe ; le crée depuis l'identifiant de la personne s'il manque. */
  private async customerRow(tx: PoolClient, stripeCustomerId: string, userId: string | null): Promise<string | null> {
    const found = await tx.query<{ id: string }>(`SELECT id FROM billing.customers WHERE stripe_customer_id = $1`, [stripeCustomerId]);
    if (found.rows[0]) return found.rows[0].id;
    if (!userId) return null;
    const user = await tx.query(`SELECT 1 FROM iam.users WHERE id = $1`, [userId]);
    if (!user.rowCount) return null;
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO billing.customers (user_id, stripe_customer_id) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id RETURNING id`,
      [userId, stripeCustomerId],
    );
    return rows[0].id;
  }

  private async apply(tx: PoolClient, ev: BillingEvent, at: Date, planForPrice: (priceId: string) => string | null) {
    switch (ev.kind) {
      case 'checkout_completed': {
        await this.customerRow(tx, ev.customerId, ev.userId);
        if (ev.couponId && /^[0-9a-f-]{36}$/i.test(ev.couponId)) {
          const owner = await tx.query<{ user_id: string }>(`SELECT user_id FROM billing.customers WHERE stripe_customer_id = $1`, [ev.customerId]);
          if (owner.rows[0]) await this.redeem(tx, ev.couponId, owner.rows[0].user_id, 'subscription');
        }
        return;
      }
      case 'subscription': {
        const customer = await this.customerRow(tx, ev.customerId, ev.userId);
        if (!customer) {
          this.logger.warn(`Abonnement ${ev.subscriptionId} : client Stripe ${ev.customerId} inconnu, ignoré.`);
          return;
        }
        const plan = ev.priceId ? planForPrice(ev.priceId) : null;
        if (!plan) {
          // Un prix absent de STRIPE_PRICES : on ne devine pas l'offre. L'erreur annule la transaction,
          // Stripe renvoie l'événement pendant trois jours : le temps de compléter STRIPE_PRICES.
          throw new Error(`Abonnement ${ev.subscriptionId} : prix ${ev.priceId} absent de STRIPE_PRICES. Complétez-le ; Stripe renverra l'événement.`);
        }
        const prev = await tx.query<{ last_event_at: Date | null }>(
          `SELECT last_event_at FROM billing.subscriptions WHERE stripe_subscription_id = $1 FOR UPDATE`,
          [ev.subscriptionId],
        );
        if (prev.rows[0] && isStale(prev.rows[0].last_event_at, at)) return;
        await tx.query(
          `INSERT INTO billing.subscriptions
             (customer_id, plan_code, stripe_subscription_id, stripe_price_id, status, current_period_end, cancel_at_period_end, last_event_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (stripe_subscription_id) DO UPDATE SET
             plan_code = EXCLUDED.plan_code, stripe_price_id = EXCLUDED.stripe_price_id, status = EXCLUDED.status,
             current_period_end = EXCLUDED.current_period_end, cancel_at_period_end = EXCLUDED.cancel_at_period_end,
             last_event_at = EXCLUDED.last_event_at, updated_at = now()`,
          [customer, plan, ev.subscriptionId, ev.priceId, ev.status, ev.currentPeriodEnd, ev.cancelAtPeriodEnd, at],
        );
        return;
      }
      case 'exam_payment': {
        if (!/^[0-9a-f-]{36}$/i.test(ev.purchaseId)) return;
        const { rows } = await tx.query<{ status: string; stripe_checkout_session_id: string | null }>(
          `SELECT status, stripe_checkout_session_id FROM billing.exam_purchases WHERE id = $1 FOR UPDATE`,
          [ev.purchaseId],
        );
        const p = rows[0];
        // L'achat doit correspondre à la session qui l'a payé : une métadonnée recopiée ailleurs ne suffit pas.
        if (!p || (p.stripe_checkout_session_id && p.stripe_checkout_session_id !== ev.checkoutSessionId)) {
          this.logger.warn(`Paiement d'examen ${ev.checkoutSessionId} : achat ${ev.purchaseId} introuvable ou d'une autre session, ignoré.`);
          return;
        }
        if (ev.outcome === 'paid' && (p.status === 'pending' || p.status === 'expired')) {
          const paid = await tx.query<{ user_id: string; coupon_id: string | null }>(
            `UPDATE billing.exam_purchases SET status = 'paid', paid_at = now(), stripe_checkout_session_id = $2,
                    stripe_payment_intent_id = COALESCE($3, stripe_payment_intent_id) WHERE id = $1 RETURNING user_id, coupon_id`,
            [ev.purchaseId, ev.checkoutSessionId, ev.paymentIntentId],
          );
          const bought = paid.rows[0];
          if (bought?.coupon_id) await this.redeem(tx, bought.coupon_id, bought.user_id, 'exam');
        } else if (ev.outcome === 'pending') {
          await tx.query(`UPDATE billing.exam_purchases SET stripe_payment_intent_id = COALESCE($2, stripe_payment_intent_id) WHERE id = $1`, [ev.purchaseId, ev.paymentIntentId]);
        } else if ((ev.outcome === 'failed' || ev.outcome === 'expired') && p.status === 'pending') {
          await tx.query(`UPDATE billing.exam_purchases SET status = 'expired' WHERE id = $1`, [ev.purchaseId]);
        }
        return;
      }
      case 'seat_payment':
        return this.applySeatPayment(tx, ev);
      case 'marketplace_payment':
        return this.applyCoursePayment(tx, ev, at);
      case 'refund': {
        // Remboursé avant d'avoir servi : la tentative n'est plus disponible. Déjà utilisé : l'historique reste.
        await tx.query(`UPDATE billing.exam_purchases SET status = 'refunded' WHERE stripe_payment_intent_id = $1 AND status = 'paid'`, [ev.paymentIntentId]);
        // Licence remboursée : la commande est marquée ; l'administrateur décide de la suite (docs/08).
        await tx.query(`UPDATE billing.seat_purchases SET status = 'refunded' WHERE stripe_payment_intent_id = $1 AND status = 'paid'`, [ev.paymentIntentId]);
        await this.refundCourse(tx, ev.paymentIntentId);
        return;
      }
      case 'invoice': {
        const customer = await this.customerRow(tx, ev.customerId, null);
        if (!customer) return;
        await tx.query(
          `INSERT INTO billing.invoices (customer_id, stripe_invoice_id, amount_cents, currency, status, hosted_url, issued_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (stripe_invoice_id) DO UPDATE SET
             amount_cents = EXCLUDED.amount_cents, hosted_url = EXCLUDED.hosted_url,
             -- « finalized » arrivé après « paid » ne rouvre pas une facture réglée ou annulée.
             status = CASE WHEN billing.invoices.status IN ('paid', 'void') AND EXCLUDED.status = 'open'
                           THEN billing.invoices.status ELSE EXCLUDED.status END`,
          [customer, ev.invoiceId, ev.amountCents, ev.currency, ev.status, ev.url, ev.issuedAt],
        );
        if (ev.status === 'paid' && ev.subscription && ev.baseCents > 0) await this.affiliateCommission(tx, customer, ev, at);
        return;
      }
    }
  }

  /**
   * Facture d'abonnement payée par un filleul : commission de son affilié, une seule par facture,
   * pendant la période ouverte par son premier paiement. Un affilié suspendu ou fermé ne gagne plus rien.
   */
  private async affiliateCommission(tx: PoolClient, customerId: string, ev: Extract<BillingEvent, { kind: 'invoice' }>, at: Date) {
    const { rows } = await tx.query<{ referral_id: string; affiliate_id: string; commission_pct: string; status: string; converted_at: Date | null }>(
      `SELECT r.id AS referral_id, a.id AS affiliate_id, a.commission_pct, a.status, r.converted_at
         FROM billing.customers c
         JOIN billing.referrals r ON r.referred_user_id = c.user_id
         JOIN billing.affiliates a ON a.id = r.affiliate_id
        WHERE c.id = $1
        FOR UPDATE OF r`,
      [customerId],
    );
    const ref = rows[0];
    if (!ref || ref.status !== 'active') return;
    if (!withinCommissionPeriod(ref.converted_at, ev.issuedAt, this.affiliate.months)) return;
    const pct = Number(ref.commission_pct);
    const amount = commissionCents(ev.baseCents, pct);
    if (amount <= 0) return;
    await tx.query(
      `INSERT INTO billing.affiliate_commissions
         (affiliate_id, referral_id, stripe_invoice_id, base_cents, commission_pct, amount_cents, currency, available_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (stripe_invoice_id) DO NOTHING`,
      [ref.affiliate_id, ref.referral_id, ev.invoiceId, ev.baseCents, pct, amount, ev.currency, availableAt(at, this.affiliate.holdDays)],
    );
    await tx.query(`UPDATE billing.referrals SET converted_at = coalesce(converted_at, $2) WHERE id = $1`, [ref.referral_id, ev.issuedAt]);
  }

  /**
   * Cours de la marketplace payé : accès ouvert et gain du vendeur (part du montant hors taxes, taux du
   * vendeur au moment du paiement), versable après le délai, dans la même transaction que l'événement.
   */
  private async applyCoursePayment(tx: PoolClient, ev: Extract<BillingEvent, { kind: 'marketplace_payment' }>, at: Date) {
    if (!/^[0-9a-f-]{36}$/i.test(ev.orderId)) return;
    const { rows } = await tx.query<{ status: string; stripe_checkout_session_id: string | null; product_id: string; buyer_id: string; share: string }>(
      `SELECT o.status, o.stripe_checkout_session_id, o.product_id, o.buyer_id, s.revenue_share_pct AS share
         FROM billing.marketplace_orders o JOIN billing.sellers s ON s.user_id = o.seller_id
        WHERE o.id = $1 FOR UPDATE OF o`,
      [ev.orderId],
    );
    const o = rows[0];
    if (!o || (o.stripe_checkout_session_id && o.stripe_checkout_session_id !== ev.checkoutSessionId)) {
      this.logger.warn(`Paiement de cours ${ev.checkoutSessionId} : commande ${ev.orderId} introuvable ou d'une autre session, ignoré.`);
      return;
    }
    if (ev.outcome === 'paid' && (o.status === 'pending' || o.status === 'expired')) {
      const net = Math.max(0, ev.amountCents - ev.taxCents);
      const pct = Number(o.share);
      const earned = sellerCents(net, pct);
      await tx.query(
        `UPDATE billing.marketplace_orders
            SET status = 'paid', paid_at = $2, stripe_checkout_session_id = $3, stripe_payment_intent_id = COALESCE($4, stripe_payment_intent_id),
                amount_cents = $5, tax_cents = $6, net_cents = $7, share_pct = $8, seller_cents = $9,
                earning_status = CASE WHEN $9 > 0 THEN 'pending' ELSE 'none' END, available_at = $10
          WHERE id = $1`,
        [ev.orderId, at, ev.checkoutSessionId, ev.paymentIntentId, ev.amountCents, ev.taxCents, net, pct, earned,
          availableAt(at, this.marketplace.holdDays)],
      );
      // Un accès déjà ouvert (offert, ou deuxième paiement) reste tel quel ; le doublon se rembourse depuis Stripe.
      const granted = await tx.query(
        `INSERT INTO billing.marketplace_access (product_id, user_id, source, order_id) VALUES ($1, $2, 'purchase', $3)
         ON CONFLICT (product_id, user_id) DO NOTHING`,
        [o.product_id, o.buyer_id, ev.orderId],
      );
      if (!granted.rowCount) this.logger.warn(`Commande ${ev.orderId} payée alors que l'accès existait déjà : à rembourser depuis Stripe.`);
    } else if (ev.outcome === 'pending') {
      await tx.query(`UPDATE billing.marketplace_orders SET stripe_payment_intent_id = COALESCE($2, stripe_payment_intent_id) WHERE id = $1`, [ev.orderId, ev.paymentIntentId]);
    } else if ((ev.outcome === 'failed' || ev.outcome === 'expired') && o.status === 'pending') {
      await tx.query(`UPDATE billing.marketplace_orders SET status = 'expired' WHERE id = $1`, [ev.orderId]);
    }
  }

  /**
   * Cours remboursé en totalité : l'accès acheté se ferme, le gain non encore réservé pour un versement
   * est annulé. Déjà versé (ou en cours de versement) : il reste, et l'administrateur le récupère (docs/08).
   */
  private async refundCourse(tx: PoolClient, paymentIntentId: string) {
    const { rows } = await tx.query<{ id: string; earning_status: string; payout_id: string | null }>(
      `UPDATE billing.marketplace_orders
          SET status = 'refunded', refunded_at = now(),
              earning_status = CASE WHEN earning_status = 'pending' AND payout_id IS NULL THEN 'void' ELSE earning_status END,
              void_reason = CASE WHEN earning_status = 'pending' AND payout_id IS NULL THEN 'remboursé' ELSE void_reason END
        WHERE stripe_payment_intent_id = $1 AND status = 'paid'
        RETURNING id, earning_status, payout_id`,
      [paymentIntentId],
    );
    for (const r of rows) {
      await tx.query(`DELETE FROM billing.marketplace_access WHERE order_id = $1`, [r.id]);
      if (r.payout_id) this.logger.warn(`Commande ${r.id} remboursée après le versement du vendeur : part à récupérer (docs/08, Marketplace).`);
    }
  }

  /**
   * Commande de sièges payée : la licence prend effet dans la même transaction que l'événement.
   * Nouvelle organisation : l'acheteur en devient propriétaire. Renouvellement : 12 mois de plus.
   * Ajout : sièges supplémentaires jusqu'à la fin de la licence en cours.
   */
  private async applySeatPayment(tx: PoolClient, ev: Extract<BillingEvent, { kind: 'seat_payment' }>) {
    if (!/^[0-9a-f-]{36}$/i.test(ev.purchaseId)) return;
    const { rows } = await tx.query<{
      status: string; stripe_checkout_session_id: string | null; action: 'new' | 'renew' | 'add_seats'; buyer_id: string;
      organization_id: string | null; organization_kind: string; organization_name: string; seats: number;
    }>(
      `SELECT status, stripe_checkout_session_id, action, buyer_id, organization_id, organization_kind, organization_name, seats
         FROM billing.seat_purchases WHERE id = $1 FOR UPDATE`,
      [ev.purchaseId],
    );
    const p = rows[0];
    // La commande doit correspondre à la session qui l'a payée : une métadonnée recopiée ailleurs ne suffit pas.
    if (!p || p.stripe_checkout_session_id !== ev.checkoutSessionId) {
      this.logger.warn(`Paiement de licence ${ev.checkoutSessionId} : commande ${ev.purchaseId} introuvable ou d'une autre session, ignoré.`);
      return;
    }
    if (ev.outcome === 'pending') {
      await tx.query(`UPDATE billing.seat_purchases SET stripe_payment_intent_id = COALESCE($2, stripe_payment_intent_id) WHERE id = $1`, [ev.purchaseId, ev.paymentIntentId]);
      return;
    }
    if (ev.outcome !== 'paid') {
      if (p.status === 'pending') await tx.query(`UPDATE billing.seat_purchases SET status = 'expired' WHERE id = $1`, [ev.purchaseId]);
      return;
    }
    if (p.status !== 'pending' && p.status !== 'expired') return; // déjà appliquée

    let orgId = p.organization_id;
    const months = `${LICENCE_MONTHS} months`;
    if (p.action === 'new') {
      for (let attempt = 0; !orgId && attempt < 5; attempt++) {
        const created = await tx.query<{ id: string }>(
          `INSERT INTO iam.organizations (name, slug, kind, seats, licence_starts_at, licence_ends_at, seat_plan, created_by)
           VALUES ($1, $2, $3, $4, now(), now() + $5::interval, 'pro', $6) ON CONFLICT (slug) DO NOTHING RETURNING id`,
          [p.organization_name, slugFor(p.organization_name, randomBytes(3).toString('hex')), p.organization_kind, p.seats, months, p.buyer_id],
        );
        orgId = created.rows[0]?.id ?? null;
      }
      if (!orgId) throw new Error(`Commande ${ev.purchaseId} : identifiant d'organisation introuvable, Stripe renverra l'événement.`);
      // L'acheteur occupe le premier siège, comme propriétaire.
      await tx.query(
        `INSERT INTO iam.memberships (organization_id, user_id, role_code) VALUES ($1, $2, 'org_owner')
         ON CONFLICT (organization_id, user_id) DO UPDATE SET role_code = 'org_owner'`,
        [orgId, p.buyer_id],
      );
    } else if (!orgId) {
      this.logger.warn(`Paiement de licence ${ev.purchaseId} : l'organisation n'existe plus, à rembourser par l'administrateur.`);
    } else if (p.action === 'renew') {
      await tx.query(
        `UPDATE iam.organizations SET seats = $2,
                licence_starts_at = CASE WHEN licence_ends_at IS NULL OR licence_ends_at <= now() THEN now() ELSE licence_starts_at END,
                licence_ends_at = greatest(coalesce(licence_ends_at, now()), now()) + $3::interval, updated_at = now()
          WHERE id = $1`,
        [orgId, p.seats, months],
      );
    } else {
      await tx.query(`UPDATE iam.organizations SET seats = seats + $2, updated_at = now() WHERE id = $1`, [orgId, p.seats]);
    }
    await tx.query(
      `UPDATE billing.seat_purchases SET status = 'paid', paid_at = now(), organization_id = coalesce($2, organization_id),
              stripe_payment_intent_id = COALESCE($3, stripe_payment_intent_id) WHERE id = $1`,
      [ev.purchaseId, orgId, ev.paymentIntentId],
    );
    if (orgId) {
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'organization.licence_purchased', 'organization', $2, $3)`,
        [p.buyer_id, orgId, JSON.stringify({ action: p.action, seats: p.seats, purchaseId: ev.purchaseId })],
      );
    }
  }
}
