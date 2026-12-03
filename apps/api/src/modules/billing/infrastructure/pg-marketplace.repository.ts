import { Injectable } from '@nestjs/common';
import type { AdminProductDto, MarketplaceItemDto, SalesReportRowDto, SellerCourseDto, SellerSaleDto } from '@sysmaster/contracts';
import type { PoolClient } from 'pg';
import { leaderboardName } from '../../gamification/domain/rules';
import { Database } from '../../../shared/database.module';
import {
  AdminSellerRow, MarketplaceRepository, ProductRow, SellerRow, SellerTotals, StartedSellerPayout,
} from '../application/marketplace.ports';
import type { ItemKind, ProductStatus, SellerStatus } from '../domain/marketplace';

/** Autrice ou auteur d'un cours (alias c) : la personne qui en a écrit la première version publiée. */
const COURSE_AUTHOR = `(SELECT r.author_id FROM editorial.revisions r
                         WHERE r.kind = 'course' AND r.course_id = c.id AND r.is_new AND r.status = 'published'
                         ORDER BY r.reviewed_at LIMIT 1)`;

/** Un cours se vend s'il est publié, écrit par la personne, et hors des parcours officiels. */
const SELLABLE = `c.status = 'published' AND ${COURSE_AUTHOR} = $1
                  AND NOT EXISTS (SELECT 1 FROM learning.path_courses pc WHERE pc.course_id = c.id)`;

/** Autrice ou auteur d'un lab (alias t) : la personne qui en a écrit la première version publiée. */
const LAB_AUTHOR = `(SELECT r.author_id FROM editorial.revisions r
                      WHERE r.kind = 'lab' AND r.lab_id = t.id AND r.is_new AND r.status = 'published'
                      ORDER BY r.reviewed_at LIMIT 1)`;

/** Lab (alias t) exigé par une certification : il reste ouvert à tous. */
const REQUIRED_LAB = `EXISTS (SELECT 1 FROM assessment.certifications ce WHERE t.slug = ANY(ce.required_labs))`;

/** Un lab se vend s'il est publié, simulé, écrit par la personne, et exigé par aucune certification. */
const SELLABLE_LAB = `t.status = 'published' AND t.runtime = 'simulation' AND ${LAB_AUTHOR} = $1 AND NOT ${REQUIRED_LAB}`;

/** Autrice ou auteur d'un quiz (alias z) : la personne qui en a écrit la première version publiée. */
const QUIZ_AUTHOR = `(SELECT r.author_id FROM editorial.revisions r
                       WHERE r.kind = 'quiz' AND r.quiz_id = z.id AND r.is_new AND r.status = 'published'
                       ORDER BY r.reviewed_at LIMIT 1)`;

/** Quiz (alias z) relié à une fiche de commande : il accompagne la documentation, ouverte à tous. */
const LINKED_QUIZ = `EXISTS (SELECT 1 FROM kb.command_links l WHERE l.target_type = 'quiz' AND l.target_id = z.id)`;

/** Un pack d'exercices se vend s'il est publié, d'entraînement, écrit par la personne, et relié à aucune fiche. */
const SELLABLE_QUIZ = `z.status = 'published' AND z.kind = 'practice' AND ${QUIZ_AUTHOR} = $1 AND NOT ${LINKED_QUIZ}`;

/** Colonne de la cible d'une mise en vente (liste fermée : jamais une valeur reçue). */
const TARGET: Record<ItemKind, 'course_id' | 'lab_id' | 'quiz_id'> = { course: 'course_id', lab: 'lab_id', quiz: 'quiz_id' };

/** Cible d'une mise en vente (alias p) : cours (c), lab (t) ou pack d'exercices (z). */
const ITEM_JOIN = `LEFT JOIN learning.courses c ON c.id = p.course_id LEFT JOIN labs.lab_templates t ON t.id = p.lab_id
                   LEFT JOIN assessment.quizzes z ON z.id = p.quiz_id`;
const ITEM_COLUMNS = `CASE WHEN p.course_id IS NOT NULL THEN 'course' WHEN p.lab_id IS NOT NULL THEN 'lab' ELSE 'quiz' END AS kind,
                      coalesce(p.course_id, p.lab_id, p.quiz_id) AS target_id,
                      coalesce(c.slug, t.slug, z.slug) AS slug, coalesce(c.title, t.title, z.title) AS title`;

/** Statut d'un gain vu de l'extérieur, à la date $2 : « versable » une fois le délai passé. */
const EARNING_SQL = `CASE WHEN o.earning_status = 'pending' AND o.available_at <= $2 THEN 'available' ELSE o.earning_status END`;

const TOTALS_SQL = (seller: string, now: string) => `
  (SELECT count(*)::int FROM billing.marketplace_orders o WHERE o.seller_id = ${seller} AND o.status = 'paid') AS sales,
  (SELECT coalesce(sum(seller_cents), 0)::int FROM billing.marketplace_orders o
    WHERE o.seller_id = ${seller} AND o.earning_status = 'pending' AND o.available_at > ${now}) AS pending_cents,
  (SELECT coalesce(sum(seller_cents), 0)::int FROM billing.marketplace_orders o
    WHERE o.seller_id = ${seller} AND o.earning_status = 'pending' AND o.payout_id IS NULL AND o.available_at <= ${now}) AS available_cents,
  (SELECT coalesce(sum(seller_cents), 0)::int FROM billing.marketplace_orders o WHERE o.seller_id = ${seller} AND o.earning_status = 'paid') AS paid_cents,
  EXISTS (SELECT 1 FROM billing.seller_payouts p WHERE p.seller_id = ${seller} AND p.status = 'pending') AS payout_in_progress`;

type TotalsRow = { sales: number; pending_cents: number; available_cents: number; paid_cents: number; payout_in_progress: boolean };
const toTotals = (r: TotalsRow): SellerTotals => ({
  sales: r.sales, pendingCents: r.pending_cents, availableCents: r.available_cents, paidCents: r.paid_cents, payoutInProgress: r.payout_in_progress,
});

type ProductSqlRow = {
  id: string; seller_id: string; kind: ItemKind; target_id: string; slug: string; title: string; price_cents: number; currency: string;
  status: ProductStatus; seller_status: SellerStatus;
};
const PRODUCT = `SELECT p.id, p.seller_id, ${ITEM_COLUMNS}, p.price_cents, p.currency, p.status, s.status AS seller_status
                   FROM billing.marketplace_products p ${ITEM_JOIN}
                   JOIN billing.sellers s ON s.user_id = p.seller_id`;
const toProduct = (r: ProductSqlRow): ProductRow => ({
  id: r.id, sellerId: r.seller_id, kind: r.kind, targetId: r.target_id, slug: r.slug, title: r.title, priceCents: r.price_cents,
  currency: r.currency.trim(), status: r.status, sellerStatus: r.seller_status,
});

const audit = (tx: PoolClient, actor: string, action: string, type: string, target: string, metadata: object) =>
  tx.query(
    `INSERT INTO platform.audit_log (actor_id, action, target_type, target_id, metadata) VALUES ($1, $2, $3, $4, $5)`,
    [actor, action, type, target, JSON.stringify(metadata)],
  );

@Injectable()
export class PgMarketplaceRepository extends MarketplaceRepository {
  constructor(private readonly db: Database) {
    super();
  }

  async seller(userId: string): Promise<SellerRow | null> {
    const { rows } = await this.db.query<{ user_id: string; status: SellerStatus; revenue_share_pct: string; created_at: Date }>(
      `SELECT user_id, status, revenue_share_pct, created_at FROM billing.sellers WHERE user_id = $1`, [userId],
    );
    const r = rows[0];
    return r ? { userId: r.user_id, status: r.status, sharePct: Number(r.revenue_share_pct), createdAt: r.created_at } : null;
  }

  async joinSeller(userId: string, sharePct: number): Promise<void> {
    await this.db.query(`INSERT INTO billing.sellers (user_id, revenue_share_pct) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`, [userId, sharePct]);
  }

  async authoredItems(userId: string): Promise<SellerCourseDto[]> {
    const { rows } = await this.db.query<{
      kind: ItemKind; id: string; slug: string; title: string; product_id: string | null; price_cents: number | null; currency: string | null;
      status: ProductStatus | null; review_note: string | null; sales: number;
    }>(
      `SELECT i.*, p.id AS product_id, p.price_cents, p.currency, p.status, p.review_note,
              (SELECT count(*)::int FROM billing.marketplace_orders o WHERE o.product_id = p.id AND o.status = 'paid') AS sales
         FROM (SELECT 'course' AS kind, c.id, c.slug, c.title FROM learning.courses c WHERE ${SELLABLE}
               UNION ALL
               SELECT 'lab', t.id, t.slug, t.title FROM labs.lab_templates t WHERE ${SELLABLE_LAB}
               UNION ALL
               SELECT 'quiz', z.id, z.slug, z.title FROM assessment.quizzes z WHERE ${SELLABLE_QUIZ}) i
         LEFT JOIN billing.marketplace_products p ON coalesce(p.course_id, p.lab_id, p.quiz_id) = i.id AND p.seller_id = $1
        ORDER BY i.kind, i.title`,
      [userId],
    );
    return rows.map((r) => ({
      kind: r.kind, id: r.id, slug: r.slug, title: r.title,
      product: r.product_id
        ? { id: r.product_id, priceCents: r.price_cents!, currency: r.currency!.trim(), status: r.status!, reviewNote: r.review_note, sales: r.sales }
        : null,
    }));
  }

  async product(id: string): Promise<ProductRow | null> {
    const { rows } = await this.db.query<ProductSqlRow>(`${PRODUCT} WHERE p.id = $1`, [id]);
    return rows[0] ? toProduct(rows[0]) : null;
  }

  async productOf(kind: ItemKind, targetId: string): Promise<ProductRow | null> {
    const { rows } = await this.db.query<ProductSqlRow>(`${PRODUCT} WHERE p.${TARGET[kind]} = $1`, [targetId]);
    return rows[0] ? toProduct(rows[0]) : null;
  }

  async ownsSellable(userId: string, kind: ItemKind, targetId: string): Promise<boolean> {
    const sql = {
      course: `SELECT 1 FROM learning.courses c WHERE c.id = $2 AND ${SELLABLE}`,
      lab: `SELECT 1 FROM labs.lab_templates t WHERE t.id = $2 AND ${SELLABLE_LAB}`,
      quiz: `SELECT 1 FROM assessment.quizzes z WHERE z.id = $2 AND ${SELLABLE_QUIZ}`,
    }[kind];
    const { rows } = await this.db.query(sql, [userId, targetId]);
    return rows.length > 0;
  }

  async linkedToCommand(quizId: string): Promise<boolean> {
    const { rows } = await this.db.query(`SELECT 1 FROM assessment.quizzes z WHERE z.id = $1 AND ${LINKED_QUIZ}`, [quizId]);
    return rows.length > 0;
  }

  async requiredByCertification(labId: string): Promise<boolean> {
    const { rows } = await this.db.query(`SELECT 1 FROM labs.lab_templates t WHERE t.id = $1 AND ${REQUIRED_LAB}`, [labId]);
    return rows.length > 0;
  }

  saveListing(sellerId: string, kind: ItemKind, targetId: string, priceCents: number): Promise<void> {
    const column = TARGET[kind];
    return this.db.transaction(async (tx) => {
      const before = await tx.query<{ id: string; price_cents: number; status: ProductStatus }>(
        `SELECT id, price_cents, status FROM billing.marketplace_products WHERE ${column} = $1 FOR UPDATE`, [targetId],
      );
      const { rows } = await tx.query<{ id: string; status: ProductStatus }>(
        `INSERT INTO billing.marketplace_products (seller_id, ${column}, price_cents) VALUES ($1, $2, $3)
         ON CONFLICT (${column}) DO UPDATE SET price_cents = EXCLUDED.price_cents, updated_at = now(),
           status = CASE WHEN billing.marketplace_products.status = 'published' THEN 'published' ELSE 'pending' END,
           review_note = CASE WHEN billing.marketplace_products.status = 'published' THEN billing.marketplace_products.review_note END
         WHERE billing.marketplace_products.seller_id = EXCLUDED.seller_id
         RETURNING id, status`,
        [sellerId, targetId, priceCents],
      );
      if (!rows[0]) return;
      const b = before.rows[0];
      await audit(tx, sellerId, 'marketplace.listing_saved', 'marketplace_product', rows[0].id, {
        kind, before: b ? { priceCents: b.price_cents, status: b.status } : null, after: { priceCents, status: rows[0].status },
      });
    });
  }

  retire(productId: string, sellerId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ status: ProductStatus }>(
        `SELECT status FROM billing.marketplace_products WHERE id = $1 AND seller_id = $2 AND status IN ('pending', 'published') FOR UPDATE`,
        [productId, sellerId],
      );
      if (!rows[0]) return false;
      await tx.query(`UPDATE billing.marketplace_products SET status = 'retired', updated_at = now() WHERE id = $1`, [productId]);
      await audit(tx, sellerId, 'marketplace.listing_retired', 'marketplace_product', productId, { before: rows[0].status });
      return true;
    });
  }

  async totals(sellerId: string, now: Date): Promise<SellerTotals> {
    const { rows } = await this.db.query<TotalsRow>(`SELECT ${TOTALS_SQL('$1', '$2')}`, [sellerId, now]);
    return toTotals(rows[0]);
  }

  async sales(sellerId: string, now: Date, limit: number): Promise<SellerSaleDto[]> {
    const { rows } = await this.db.query<{
      paid_at: Date; kind: ItemKind; title: string; amount_cents: number; seller_cents: number | null; currency: string; status: SellerSaleDto['status'] | 'none';
      available_at: Date | null; refunded: boolean;
    }>(
      `SELECT o.paid_at, ${ITEM_COLUMNS}, o.amount_cents, o.seller_cents, o.currency, ${EARNING_SQL} AS status, o.available_at,
              o.status = 'refunded' AS refunded
         FROM billing.marketplace_orders o
         JOIN billing.marketplace_products p ON p.id = o.product_id ${ITEM_JOIN}
        WHERE o.seller_id = $1 AND o.paid_at IS NOT NULL
        ORDER BY o.paid_at DESC LIMIT $3`,
      [sellerId, now, limit],
    );
    return rows.map((r) => ({
      date: r.paid_at.toISOString(), kind: r.kind, title: r.title, amountCents: r.amount_cents, sellerCents: r.seller_cents ?? 0, currency: r.currency.trim(),
      status: r.status === 'none' ? 'void' : r.status, availableAt: r.available_at?.toISOString() ?? null, refunded: r.refunded,
    }));
  }

  async payouts(sellerId: string, limit: number) {
    const { rows } = await this.db.query<{ created_at: Date; amount_cents: number; currency: string; status: 'pending' | 'paid' | 'failed' }>(
      `SELECT created_at, amount_cents, currency, status FROM billing.seller_payouts WHERE seller_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [sellerId, limit],
    );
    return rows.map((r) => ({ createdAt: r.created_at.toISOString(), amountCents: r.amount_cents, currency: r.currency.trim(), status: r.status }));
  }

  async catalog(): Promise<MarketplaceItemDto[]> {
    const { rows } = await this.db.query<{
      id: string; kind: ItemKind; slug: string; title: string; summary: string | null; topic: MarketplaceItemDto['topic'];
      difficulty: MarketplaceItemDto['difficulty']; lessons: number | null; ttl_minutes: number | null; questions: number | null; price_cents: number; currency: string; seller: string;
    }>(
      `SELECT p.id, ${ITEM_COLUMNS}, coalesce(c.summary, t.objectives[1]) AS summary,
              coalesce(c.platform::text, t.category, z.platform::text, 'cross_platform') AS topic,
              coalesce(c.difficulty, t.difficulty, (SELECT mode() WITHIN GROUP (ORDER BY x.difficulty) FROM assessment.quiz_questions qq
                                                     JOIN assessment.questions x ON x.id = qq.question_id WHERE qq.quiz_id = z.id), 'beginner')::text AS difficulty,
              t.ttl_minutes,
              CASE WHEN c.id IS NOT NULL THEN
                (SELECT count(*)::int FROM learning.lessons l JOIN learning.modules m ON m.id = l.module_id WHERE m.course_id = c.id) END AS lessons,
              CASE WHEN z.id IS NOT NULL THEN (SELECT count(*)::int FROM assessment.quiz_questions qq WHERE qq.quiz_id = z.id) END AS questions,
              p.price_cents, p.currency, u.display_name AS seller
         FROM billing.marketplace_products p ${ITEM_JOIN}
         JOIN billing.sellers s ON s.user_id = p.seller_id AND s.status = 'active'
         JOIN iam.users u ON u.id = p.seller_id
        WHERE p.status = 'published' AND coalesce(c.status::text, t.status::text, z.status::text) = 'published'
        ORDER BY p.published_at DESC`,
    );
    return rows.map((r) => ({
      productId: r.id, kind: r.kind, slug: r.slug, title: r.title, summary: r.summary ?? '', topic: r.topic, difficulty: r.difficulty,
      lessons: r.lessons, ttlMinutes: r.ttl_minutes, questions: r.questions, priceCents: r.price_cents, currency: r.currency.trim(), seller: leaderboardName(r.seller),
    }));
  }

  async hasAccess(productId: string, userId: string): Promise<boolean> {
    const { rows } = await this.db.query(`SELECT 1 FROM billing.marketplace_access WHERE product_id = $1 AND user_id = $2`, [productId, userId]);
    return rows.length > 0;
  }

  async createOrder(o: { productId: string; buyerId: string; sellerId: string; amountCents: number; currency: string }): Promise<string> {
    const { rows } = await this.db.query<{ id: string }>(
      `INSERT INTO billing.marketplace_orders (product_id, buyer_id, seller_id, amount_cents, currency, withdrawal_waiver_at)
       VALUES ($1, $2, $3, $4, $5, now()) RETURNING id`,
      [o.productId, o.buyerId, o.sellerId, o.amountCents, o.currency],
    );
    return rows[0].id;
  }

  async attachCheckout(orderId: string, sessionId: string): Promise<void> {
    await this.db.query(`UPDATE billing.marketplace_orders SET stripe_checkout_session_id = $2 WHERE id = $1`, [orderId, sessionId]);
  }

  // --- Administration ---------------------------------------------------------------

  async adminProducts(): Promise<AdminProductDto[]> {
    const { rows } = await this.db.query<{
      id: string; kind: ItemKind; slug: string; title: string; seller: string; email: string; price_cents: number; currency: string; status: ProductStatus;
      review_note: string | null; created_at: Date; sales: number;
    }>(
      `SELECT p.id, ${ITEM_COLUMNS}, u.display_name AS seller, u.email, p.price_cents, p.currency, p.status, p.review_note, p.created_at,
              (SELECT count(*)::int FROM billing.marketplace_orders o WHERE o.product_id = p.id AND o.status = 'paid') AS sales
         FROM billing.marketplace_products p ${ITEM_JOIN} JOIN iam.users u ON u.id = p.seller_id
        ORDER BY (p.status = 'pending') DESC, p.updated_at DESC`,
    );
    return rows.map((r) => ({
      id: r.id, kind: r.kind, slug: r.slug, title: r.title, seller: r.seller, sellerEmail: r.email, priceCents: r.price_cents, currency: r.currency.trim(),
      status: r.status, reviewNote: r.review_note, createdAt: r.created_at.toISOString(), sales: r.sales,
    }));
  }

  review(productId: string, decision: 'publish' | 'reject' | 'retire', note: string | null, adminId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ status: ProductStatus; course_id: string | null; lab_id: string | null; quiz_id: string | null; published_at: Date | null }>(
        `SELECT status, course_id, lab_id, quiz_id, published_at FROM billing.marketplace_products WHERE id = $1 FOR UPDATE`, [productId],
      );
      const p = rows[0];
      const allowed = { publish: ['pending'], reject: ['pending'], retire: ['pending', 'published'] }[decision];
      if (!p || !allowed.includes(p.status)) return false;
      const status = { publish: 'published', reject: 'rejected', retire: 'retired' }[decision];
      await tx.query(
        `UPDATE billing.marketplace_products
            SET status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now(),
                published_at = CASE WHEN $2 = 'published' THEN coalesce(published_at, now()) ELSE published_at END
          WHERE id = $1`,
        [productId, status, note, adminId],
      );
      let early = 0;
      if (decision === 'publish' && !p.published_at) {
        // Première mise en vente : les personnes qui avaient déjà commencé ce cours (ouvert ce lab, fait ce quiz), libre jusque-là, gardent l'accès.
        const granted = p.quiz_id
          ? await tx.query(
            `INSERT INTO billing.marketplace_access (product_id, user_id, source)
             SELECT DISTINCT $1::uuid, a.user_id, 'early' FROM assessment.attempts a WHERE a.quiz_id = $2
             ON CONFLICT DO NOTHING`,
            [productId, p.quiz_id],
          )
          : p.course_id
          ? await tx.query(
            `INSERT INTO billing.marketplace_access (product_id, user_id, source)
             SELECT DISTINCT $1::uuid, lp.user_id, 'early' FROM learning.lesson_progress lp
               JOIN learning.lessons l ON l.id = lp.lesson_id JOIN learning.modules m ON m.id = l.module_id
              WHERE m.course_id = $2
             ON CONFLICT DO NOTHING`,
            [productId, p.course_id],
          )
          : await tx.query(
            `INSERT INTO billing.marketplace_access (product_id, user_id, source)
             SELECT DISTINCT $1::uuid, i.user_id, 'early' FROM labs.instances i WHERE i.template_id = $2
             ON CONFLICT DO NOTHING`,
            [productId, p.lab_id],
          );
        early = granted.rowCount ?? 0;
      }
      await audit(tx, adminId, `marketplace.listing_${decision}`, 'marketplace_product', productId, { before: p.status, note, earlyAccess: early });
      return true;
    });
  }

  async sellers(now: Date): Promise<AdminSellerRow[]> {
    const { rows } = await this.db.query<TotalsRow & {
      user_id: string; status: SellerStatus; revenue_share_pct: string; created_at: Date; display_name: string; email: string; payouts_enabled: boolean;
    }>(
      `SELECT s.user_id, s.status, s.revenue_share_pct, s.created_at, u.display_name, u.email,
              coalesce(pa.payouts_enabled, false) AS payouts_enabled, ${TOTALS_SQL('s.user_id', '$1')}
         FROM billing.sellers s JOIN iam.users u ON u.id = s.user_id
         LEFT JOIN billing.payout_accounts pa ON pa.user_id = s.user_id
        ORDER BY s.created_at DESC`,
      [now],
    );
    return rows.map((r) => ({
      userId: r.user_id, status: r.status, sharePct: Number(r.revenue_share_pct), createdAt: r.created_at, name: r.display_name, email: r.email,
      payoutsEnabled: r.payouts_enabled, ...toTotals(r),
    }));
  }

  updateSeller(userId: string, patch: { status?: 'active' | 'suspended'; sharePct?: number }, adminId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{ status: string; revenue_share_pct: string }>(
        `SELECT status, revenue_share_pct FROM billing.sellers WHERE user_id = $1 AND status <> 'closed' FOR UPDATE`, [userId],
      );
      if (!rows[0]) return false;
      await tx.query(
        `UPDATE billing.sellers SET status = coalesce($2, status), revenue_share_pct = coalesce($3, revenue_share_pct) WHERE user_id = $1`,
        [userId, patch.status ?? null, patch.sharePct ?? null],
      );
      await audit(tx, adminId, 'marketplace.seller_updated', 'seller', userId, {
        before: { status: rows[0].status, sharePct: Number(rows[0].revenue_share_pct) }, after: patch,
      });
      return true;
    });
  }

  gift(productId: string, email: string, adminId: string): Promise<boolean | null> {
    return this.db.transaction(async (tx) => {
      const user = await tx.query<{ id: string }>(`SELECT id FROM iam.users WHERE lower(email) = lower($1) AND status <> 'deleted'`, [email]);
      if (!user.rows[0]) return null;
      const { rowCount } = await tx.query(
        `INSERT INTO billing.marketplace_access (product_id, user_id, source)
         SELECT $1, $2, 'gift' WHERE EXISTS (SELECT 1 FROM billing.marketplace_products WHERE id = $1) ON CONFLICT DO NOTHING`,
        [productId, user.rows[0].id],
      );
      if (!rowCount) return false;
      await audit(tx, adminId, 'marketplace.access_gift', 'marketplace_product', productId, { userId: user.rows[0].id });
      return true;
    });
  }

  startPayout(sellerId: string, now: Date, adminId: string): Promise<StartedSellerPayout | null> {
    return this.db.transaction(async (tx) => {
      await tx.query(`SELECT 1 FROM billing.sellers WHERE user_id = $1 FOR UPDATE`, [sellerId]);
      // Versement resté en cours : on le reprend tel quel (même identifiant, donc même clé d'idempotence chez Stripe).
      const busy = await tx.query<{ id: string; amount_cents: number; currency: string }>(
        `SELECT id, amount_cents, currency FROM billing.seller_payouts WHERE seller_id = $1 AND status = 'pending'`, [sellerId],
      );
      if (busy.rows[0]) return { payoutId: busy.rows[0].id, amountCents: busy.rows[0].amount_cents, currency: busy.rows[0].currency.trim() };
      const { rows } = await tx.query<{ id: string; seller_cents: number; currency: string }>(
        `SELECT id, seller_cents, currency FROM billing.marketplace_orders
          WHERE seller_id = $1 AND earning_status = 'pending' AND payout_id IS NULL AND available_at <= $2 AND seller_cents > 0
          FOR UPDATE`,
        [sellerId, now],
      );
      const amount = rows.reduce((t, r) => t + r.seller_cents, 0);
      if (amount <= 0) return null;
      const currency = rows[0].currency.trim();
      const payout = await tx.query<{ id: string }>(
        `INSERT INTO billing.seller_payouts (seller_id, amount_cents, currency, created_by) VALUES ($1, $2, $3, $4) RETURNING id`,
        [sellerId, amount, currency, adminId],
      );
      await tx.query(`UPDATE billing.marketplace_orders SET payout_id = $1 WHERE id = ANY($2::uuid[])`, [payout.rows[0].id, rows.map((r) => r.id)]);
      await audit(tx, adminId, 'marketplace.seller_payout', 'seller', sellerId, { payoutId: payout.rows[0].id, amountCents: amount, sales: rows.length });
      return { payoutId: payout.rows[0].id, amountCents: amount, currency };
    });
  }

  async completePayout(payoutId: string, transferId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.query(`UPDATE billing.seller_payouts SET status = 'paid', stripe_transfer_id = $2, paid_at = now() WHERE id = $1`, [payoutId, transferId]);
      await tx.query(`UPDATE billing.marketplace_orders SET earning_status = 'paid' WHERE payout_id = $1 AND earning_status = 'pending'`, [payoutId]);
    });
  }

  async failPayout(payoutId: string, failure: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.query(`UPDATE billing.seller_payouts SET status = 'failed', failure = $2 WHERE id = $1 AND status = 'pending'`, [payoutId, failure.slice(0, 500)]);
      await tx.query(`UPDATE billing.marketplace_orders SET payout_id = NULL WHERE payout_id = $1 AND earning_status = 'pending'`, [payoutId]);
    });
  }

  async salesReport(year: number): Promise<SalesReportRowDto[]> {
    const { rows } = await this.db.query<{
      seller_id: string; name: string; email: string; sales: number; q1: number; q2: number; q3: number; q4: number; fees: number; paid_out: number;
    }>(
      `WITH sold AS (
         SELECT o.seller_id, o.amount_cents, coalesce(o.net_cents, 0) - coalesce(o.seller_cents, 0) AS fee,
                extract(quarter FROM o.paid_at AT TIME ZONE 'UTC')::int AS q
           FROM billing.marketplace_orders o
          WHERE o.status = 'paid' AND o.paid_at >= make_timestamptz($1, 1, 1, 0, 0, 0, 'UTC') AND o.paid_at < make_timestamptz($1 + 1, 1, 1, 0, 0, 0, 'UTC')
       )
       SELECT s.user_id AS seller_id, u.display_name AS name, u.email,
              (SELECT count(*)::int FROM sold WHERE sold.seller_id = s.user_id) AS sales,
              (SELECT coalesce(sum(amount_cents), 0)::int FROM sold WHERE sold.seller_id = s.user_id AND q = 1) AS q1,
              (SELECT coalesce(sum(amount_cents), 0)::int FROM sold WHERE sold.seller_id = s.user_id AND q = 2) AS q2,
              (SELECT coalesce(sum(amount_cents), 0)::int FROM sold WHERE sold.seller_id = s.user_id AND q = 3) AS q3,
              (SELECT coalesce(sum(amount_cents), 0)::int FROM sold WHERE sold.seller_id = s.user_id AND q = 4) AS q4,
              (SELECT coalesce(sum(fee), 0)::int FROM sold WHERE sold.seller_id = s.user_id) AS fees,
              (SELECT coalesce(sum(amount_cents), 0)::int FROM billing.seller_payouts p
                WHERE p.seller_id = s.user_id AND p.status = 'paid'
                  AND p.paid_at >= make_timestamptz($1, 1, 1, 0, 0, 0, 'UTC') AND p.paid_at < make_timestamptz($1 + 1, 1, 1, 0, 0, 0, 'UTC')) AS paid_out
         FROM billing.sellers s JOIN iam.users u ON u.id = s.user_id
        WHERE EXISTS (SELECT 1 FROM sold WHERE sold.seller_id = s.user_id)
        ORDER BY u.display_name`,
      [year],
    );
    return rows.map((r) => ({
      sellerId: r.seller_id, name: r.name, email: r.email, sales: r.sales, quarterCents: [r.q1, r.q2, r.q3, r.q4], feesCents: r.fees, paidOutCents: r.paid_out,
    }));
  }
}
