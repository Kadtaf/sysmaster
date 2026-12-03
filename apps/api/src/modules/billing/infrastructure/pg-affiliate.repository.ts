import { Injectable } from '@nestjs/common';
import type { AdminAffiliateCommissionDto, AffiliateCommissionDto, AffiliatePayoutDto } from '@sysmaster/contracts';
import { Database } from '../../../shared/database.module';
import {
  AdminAffiliateRow, AffiliateRepository, AffiliateRow, AffiliateStatus, AffiliateTotals, ClaimContext, StartedPayout,
} from '../application/affiliate.ports';

type Row = {
  id: string;
  user_id: string;
  referral_code: string;
  status: AffiliateStatus;
  commission_pct: string;
  stripe_connect_account_id: string | null;
  payouts_enabled: boolean;
  created_at: Date;
};

const COLUMNS = `a.id, a.user_id, a.referral_code, a.status, a.commission_pct, a.stripe_connect_account_id, a.payouts_enabled, a.created_at`;

const toRow = (r: Row): AffiliateRow => ({
  id: r.id, userId: r.user_id, code: r.referral_code, status: r.status, commissionPct: Number(r.commission_pct),
  connectAccountId: r.stripe_connect_account_id, payoutsEnabled: r.payouts_enabled, createdAt: r.created_at,
});

/** Statut vu de l'extérieur : une commission en attente dont le délai est passé est « versable ». */
const STATUS_SQL = `CASE WHEN c.status = 'pending' AND c.available_at <= $2 THEN 'available' ELSE c.status END`;

/** Totaux d'un affilié (alias a), à la date $1. */
const TOTALS_SQL = (now: string) => `
  (SELECT count(*)::int FROM billing.referrals r WHERE r.affiliate_id = a.id) AS referrals,
  (SELECT count(*)::int FROM billing.referrals r WHERE r.affiliate_id = a.id AND r.converted_at IS NOT NULL) AS converted,
  (SELECT coalesce(sum(amount_cents), 0)::int FROM billing.affiliate_commissions c WHERE c.affiliate_id = a.id AND c.status = 'pending' AND c.available_at > ${now}) AS pending_cents,
  (SELECT coalesce(sum(amount_cents), 0)::int FROM billing.affiliate_commissions c WHERE c.affiliate_id = a.id AND c.status = 'pending' AND c.payout_id IS NULL AND c.available_at <= ${now}) AS available_cents,
  (SELECT coalesce(sum(amount_cents), 0)::int FROM billing.affiliate_commissions c WHERE c.affiliate_id = a.id AND c.status = 'paid') AS paid_cents,
  EXISTS (SELECT 1 FROM billing.affiliate_payouts p WHERE p.affiliate_id = a.id AND p.status = 'pending') AS payout_in_progress`;

type TotalsRow = {
  referrals: number; converted: number; pending_cents: number; available_cents: number; paid_cents: number; payout_in_progress: boolean;
};
const toTotals = (r: TotalsRow): AffiliateTotals => ({
  referrals: r.referrals, converted: r.converted, pendingCents: r.pending_cents, availableCents: r.available_cents,
  paidCents: r.paid_cents, payoutInProgress: r.payout_in_progress,
});

@Injectable()
export class PgAffiliateRepository extends AffiliateRepository {
  constructor(private readonly db: Database) {
    super();
  }

  private async one(where: string, value: string): Promise<AffiliateRow | null> {
    const { rows } = await this.db.query<Row>(`SELECT ${COLUMNS} FROM billing.affiliates a WHERE ${where}`, [value]);
    return rows[0] ? toRow(rows[0]) : null;
  }

  byUser(userId: string) {
    return this.one('a.user_id = $1', userId);
  }

  byId(id: string) {
    return this.one('a.id = $1', id);
  }

  async byCode(code: string) {
    const { rows } = await this.db.query<Row & { display_name: string }>(
      `SELECT ${COLUMNS}, u.display_name FROM billing.affiliates a JOIN iam.users u ON u.id = a.user_id WHERE a.referral_code = $1`,
      [code],
    );
    return rows[0] ? { ...toRow(rows[0]), displayName: rows[0].display_name } : null;
  }

  async create(userId: string, code: string, commissionPct: number) {
    const { rows } = await this.db.query<Row>(
      `INSERT INTO billing.affiliates AS a (user_id, referral_code, commission_pct) VALUES ($1, $2, $3)
       ON CONFLICT (referral_code) DO NOTHING RETURNING ${COLUMNS}`,
      [userId, code, commissionPct],
    );
    return rows[0] ? toRow(rows[0]) : null;
  }

  async totals(affiliateId: string, now: Date) {
    const { rows } = await this.db.query<TotalsRow>(
      `SELECT ${TOTALS_SQL('$2')} FROM billing.affiliates a WHERE a.id = $1`, [affiliateId, now],
    );
    return toTotals(rows[0]);
  }

  async commissions(affiliateId: string, now: Date, limit: number): Promise<AffiliateCommissionDto[]> {
    return (await this.adminCommissions(affiliateId, now, limit)).map(({ createdAt, amountCents, currency, status, availableAt }) => ({
      createdAt, amountCents, currency, status, availableAt,
    }));
  }

  async adminCommissions(affiliateId: string, now: Date, limit: number): Promise<AdminAffiliateCommissionDto[]> {
    const { rows } = await this.db.query<{
      id: string; created_at: Date; amount_cents: number; base_cents: number; currency: string; status: AdminAffiliateCommissionDto['status'];
      available_at: Date; void_reason: string | null;
    }>(
      `SELECT c.id, c.created_at, c.amount_cents, c.base_cents, c.currency, ${STATUS_SQL} AS status, c.available_at, c.void_reason
         FROM billing.affiliate_commissions c WHERE c.affiliate_id = $1 ORDER BY c.created_at DESC LIMIT $3`,
      [affiliateId, now, limit],
    );
    return rows.map((r) => ({
      id: r.id, createdAt: r.created_at.toISOString(), amountCents: r.amount_cents, baseCents: r.base_cents, currency: r.currency.trim(),
      status: r.status, availableAt: r.available_at.toISOString(), voidReason: r.void_reason,
    }));
  }

  async payouts(affiliateId: string, limit: number): Promise<AffiliatePayoutDto[]> {
    const { rows } = await this.db.query<{ created_at: Date; amount_cents: number; currency: string; status: AffiliatePayoutDto['status'] }>(
      `SELECT created_at, amount_cents, currency, status FROM billing.affiliate_payouts WHERE affiliate_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [affiliateId, limit],
    );
    return rows.map((r) => ({ createdAt: r.created_at.toISOString(), amountCents: r.amount_cents, currency: r.currency.trim(), status: r.status }));
  }

  async claimContext(userId: string): Promise<ClaimContext | null> {
    const { rows } = await this.db.query<{ created_at: Date; referred: boolean; subscribed: boolean }>(
      `SELECT u.created_at,
              EXISTS (SELECT 1 FROM billing.referrals r WHERE r.referred_user_id = u.id) AS referred,
              EXISTS (SELECT 1 FROM billing.subscriptions s JOIN billing.customers c ON c.id = s.customer_id
                       WHERE c.user_id = u.id AND s.status NOT IN ('incomplete', 'incomplete_expired')) AS subscribed
         FROM iam.users u WHERE u.id = $1 AND u.status <> 'deleted'`,
      [userId],
    );
    const r = rows[0];
    return r ? { createdAt: r.created_at, alreadyReferred: r.referred, everSubscribed: r.subscribed } : null;
  }

  async createReferral(affiliateId: string, userId: string): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `INSERT INTO billing.referrals (affiliate_id, referred_user_id) VALUES ($1, $2) ON CONFLICT (referred_user_id) DO NOTHING`,
      [affiliateId, userId],
    );
    return Boolean(rowCount);
  }

  async setConnectAccount(affiliateId: string, accountId: string): Promise<void> {
    await this.db.query(`UPDATE billing.affiliates SET stripe_connect_account_id = $2 WHERE id = $1 AND stripe_connect_account_id IS NULL`, [affiliateId, accountId]);
  }

  async setPayoutsEnabled(affiliateId: string, enabled: boolean): Promise<void> {
    await this.db.query(`UPDATE billing.affiliates SET payouts_enabled = $2 WHERE id = $1 AND payouts_enabled <> $2`, [affiliateId, enabled]);
  }

  async list(now: Date): Promise<AdminAffiliateRow[]> {
    const { rows } = await this.db.query<Row & TotalsRow & { display_name: string; email: string }>(
      `SELECT ${COLUMNS}, u.display_name, u.email, ${TOTALS_SQL('$1')}
         FROM billing.affiliates a JOIN iam.users u ON u.id = a.user_id
        ORDER BY a.status = 'active' DESC, a.created_at DESC`,
      [now],
    );
    return rows.map((r) => ({ ...toRow(r), ...toTotals(r), name: r.display_name, email: r.email }));
  }

  update(id: string, patch: { status?: 'active' | 'suspended'; commissionPct?: number }, adminId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ status: string; commission_pct: string }>(
        `SELECT status, commission_pct FROM billing.affiliates WHERE id = $1 AND status <> 'closed' FOR UPDATE`, [id],
      );
      if (!rows[0]) return false;
      await tx.query(
        `UPDATE billing.affiliates SET status = coalesce($2, status), commission_pct = coalesce($3, commission_pct) WHERE id = $1`,
        [id, patch.status ?? null, patch.commissionPct ?? null],
      );
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'billing.affiliate_updated', 'affiliate', $2, $3)`,
        [adminId, id, JSON.stringify({ before: { status: rows[0].status, commissionPct: Number(rows[0].commission_pct) }, after: patch })],
      );
      return true;
    });
  }

  voidCommission(id: string, reason: string, adminId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ affiliate_id: string; amount_cents: number }>(
        `UPDATE billing.affiliate_commissions SET status = 'void', void_reason = $2
          -- Une commission réservée par un versement en cours ne s'annule plus.
          WHERE id = $1 AND status = 'pending' AND payout_id IS NULL
          RETURNING affiliate_id, amount_cents`,
        [id, reason],
      );
      if (!rows[0]) return false;
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'billing.affiliate_commission_void', 'affiliate_commission', $2, $3)`,
        [adminId, id, JSON.stringify({ affiliateId: rows[0].affiliate_id, amountCents: rows[0].amount_cents, reason })],
      );
      return true;
    });
  }

  startPayout(affiliateId: string, now: Date, adminId: string): Promise<StartedPayout | null> {
    return this.db.transaction(async (tx) => {
      await tx.query(`SELECT 1 FROM billing.affiliates WHERE id = $1 FOR UPDATE`, [affiliateId]);
      // Versement resté en cours (réponse de Stripe perdue) : on le reprend tel quel. La clé
      // d'idempotence du virement est son identifiant : Stripe ne versera pas deux fois.
      const busy = await tx.query<{ id: string; amount_cents: number; currency: string }>(
        `SELECT id, amount_cents, currency FROM billing.affiliate_payouts WHERE affiliate_id = $1 AND status = 'pending'`, [affiliateId],
      );
      if (busy.rows[0]) {
        const ids = await tx.query<{ id: string }>(`SELECT id FROM billing.affiliate_commissions WHERE payout_id = $1`, [busy.rows[0].id]);
        const p = busy.rows[0];
        return { payoutId: p.id, amountCents: p.amount_cents, currency: p.currency.trim(), commissionIds: ids.rows.map((r) => r.id) };
      }
      const { rows } = await tx.query<{ id: string; amount_cents: number; currency: string }>(
        `SELECT id, amount_cents, currency FROM billing.affiliate_commissions
          WHERE affiliate_id = $1 AND status = 'pending' AND payout_id IS NULL AND available_at <= $2 AND amount_cents > 0
          FOR UPDATE`,
        [affiliateId, now],
      );
      const amount = rows.reduce((t, r) => t + r.amount_cents, 0);
      if (amount <= 0) return null;
      const currency = rows[0].currency.trim();
      const payout = await tx.query<{ id: string }>(
        `INSERT INTO billing.affiliate_payouts (affiliate_id, amount_cents, currency, created_by) VALUES ($1, $2, $3, $4) RETURNING id`,
        [affiliateId, amount, currency, adminId],
      );
      await tx.query(`UPDATE billing.affiliate_commissions SET payout_id = $1 WHERE id = ANY($2::uuid[])`, [payout.rows[0].id, rows.map((r) => r.id)]);
      await tx.query(
        `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, 'billing.affiliate_payout', 'affiliate', $2, $3)`,
        [adminId, affiliateId, JSON.stringify({ payoutId: payout.rows[0].id, amountCents: amount, commissions: rows.length })],
      );
      return { payoutId: payout.rows[0].id, amountCents: amount, currency, commissionIds: rows.map((r) => r.id) };
    });
  }

  async completePayout(p: StartedPayout, transferId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.query(`UPDATE billing.affiliate_payouts SET status = 'paid', stripe_transfer_id = $2, paid_at = now() WHERE id = $1`, [p.payoutId, transferId]);
      await tx.query(
        `UPDATE billing.affiliate_commissions SET status = 'paid' WHERE payout_id = $1 AND status = 'pending'`,
        [p.payoutId],
      );
    });
  }

  async failPayout(payoutId: string, failure: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.query(`UPDATE billing.affiliate_payouts SET status = 'failed', failure = $2 WHERE id = $1 AND status = 'pending'`, [payoutId, failure.slice(0, 500)]);
      // Les commissions redeviennent versables pour un prochain essai.
      await tx.query(`UPDATE billing.affiliate_commissions SET payout_id = NULL WHERE payout_id = $1 AND status = 'pending'`, [payoutId]);
    });
  }
}
