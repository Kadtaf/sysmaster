import { INestApplication } from '@nestjs/common';
import type { AdminSellerDto, CourseContent, CourseDetail, SalesReportRowDto, SellerStatusDto } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { PaymentGateway } from '../src/modules/billing/application/ports';
import { PrivacyService } from '../src/modules/privacy/application/privacy.service';
import { createTestApp, newIdentity } from './helpers/test-app';
import { OfflineStripe, signedWebhook, stripeEvent } from './helpers/offline-stripe';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('Marketplace (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const stripe = new OfflineStripe();
  const users: string[] = [];
  const stamp = Date.now().toString(36);
  const courseSlug = `cours-vendu-${stamp}`;
  const pathSlug = `parcours-vendu-${stamp}`;
  const http = () => request(app.getHttpServer());
  const webhook = (event: object) => {
    const { payload, signature } = signedWebhook(event);
    return http().post('/api/v1/billing/webhook').set('content-type', 'application/json').set('stripe-signature', signature).send(payload);
  };

  async function member(roles = ['learner'], name = 'Dominique Lefèvre') {
    const token = await tokenFor({ ...newIdentity(), name }, roles);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    const me = (await as(http().get('/api/v1/me')).expect(200)).body as { id: string; email: string };
    users.push(me.id);
    return { id: me.id, email: me.email, as };
  }
  type Member = Awaited<ReturnType<typeof member>>;
  let seller: Member, reviewer: Member, admin: Member, early: Member;
  let courseId: string;
  let productId: string;

  const lesson = (slug: string) => ({
    slug, title: `Leçon ${slug}`, type: 'reading' as const, estMinutes: 5, objectives: [`Comprendre ${slug}`], contentMd: `## ${slug}\nContenu payant ${slug}.`, skills: [],
  });
  const content = (): CourseContent => ({
    slug: courseSlug, title: 'Cours vendu', summary: 'Un cours écrit pour la marketplace', platform: 'linux', difficulty: 'intermediate',
    isPremium: false, modules: [{ title: 'Bases', lessons: [lesson('l1'), lesson('l2')] }, { title: 'Suite', lessons: [lesson('l3')] }],
  });
  /** Paiement d'une commande (montant TTC et taxes) par le webhook de Stripe. */
  async function pay(orderId: string, amount = 1500, tax = 250) {
    await webhook(stripeEvent('checkout.session.completed', {
      id: `cs_course_${orderId}`, object: 'checkout.session', mode: 'payment', payment_status: 'paid', payment_intent: `pi_${orderId}`,
      customer: 'cus_x', amount_total: amount, total_details: { amount_tax: tax }, metadata: { kind: 'course', purchase_id: orderId },
    })).expect(200);
  }
  async function buy(buyer: Member) {
    await buyer.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(200);
    const orderId = (stripe.calls.filter((c) => c.method === 'createCourseCheckout').at(-1)!.args as { orderId: string }).orderId;
    await pay(orderId);
    return orderId;
  }
  const sellerStatus = async () => (await seller.as(http().get('/api/v1/me/seller')).expect(200)).body as SellerStatusDto;
  const lessonOf = (who: Member | null, slug: string) => {
    const r = http().get(`/api/v1/learning/courses/${courseSlug}/lessons/${slug}`);
    return who ? who.as(r) : r;
  };

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(stripe)));
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    [seller, reviewer, admin, early] = await Promise.all([
      member(['author'], 'Sacha Moreau'), member(['reviewer']), member(['admin']), member(),
    ]);
    // Le cours est écrit par le vendeur et relu par une autre personne.
    const draft = (await seller.as(http().post('/api/v1/editorial/revisions').send({ kind: 'course' })).expect(201)).body.id;
    await seller.as(http().put(`/api/v1/editorial/revisions/${draft}`).send(content())).expect(200);
    await seller.as(http().post(`/api/v1/editorial/revisions/${draft}/submit`)).expect(200);
    await reviewer.as(http().post(`/api/v1/editorial/revisions/${draft}/review`).send({ decision: 'approve' })).expect(200);
    courseId = (await pool.query(`SELECT id FROM learning.courses WHERE slug = $1`, [courseSlug])).rows[0].id;
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM billing.marketplace_access WHERE product_id IN (SELECT id FROM billing.marketplace_products WHERE course_id = $1)`, [courseId]);
    await pool.query(`DELETE FROM billing.marketplace_orders WHERE product_id IN (SELECT id FROM billing.marketplace_products WHERE course_id = $1)`, [courseId]);
    await pool.query(`DELETE FROM billing.seller_payouts WHERE seller_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.marketplace_products WHERE course_id = $1`, [courseId]);
    await pool.query(`DELETE FROM billing.sellers WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.payout_accounts WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.invoices WHERE customer_id IN (SELECT id FROM billing.customers WHERE user_id = ANY($1::uuid[]))`, [users]);
    await pool.query(`DELETE FROM billing.customers WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM learning.learning_paths WHERE slug = $1`, [pathSlug]);
    await pool.query(`DELETE FROM learning.courses WHERE slug = $1`, [courseSlug]);
    await pool?.end();
    await app?.close();
  });

  it('mise en vente : conditions, cours écrit par le vendeur, validation par un administrateur', async () => {
    // Une personne avait commencé le cours quand il était libre : elle gardera l'accès.
    const l1 = (await lessonOf(early, 'l1').expect(200)).body.id;
    await early.as(http().post(`/api/v1/learning/lessons/${l1}/complete`)).expect(200);

    await early.as(http().post('/api/v1/me/seller').send({ acceptTerms: true })).expect(403);
    expect((await sellerStatus()).seller).toBeNull();
    await seller.as(http().post('/api/v1/me/seller').send({})).expect(400);
    const joined = (await seller.as(http().post('/api/v1/me/seller').send({ acceptTerms: true })).expect(200)).body as SellerStatusDto;
    expect(joined.seller).toMatchObject({ status: 'active', sharePct: 70, sales: 0 });
    expect(joined.seller!.items).toEqual([expect.objectContaining({ kind: 'course', id: courseId, slug: courseSlug, product: null })]);

    // Un autre auteur ne vend pas ce cours ; le prix reste entre 1 € et 500 €.
    const other = await member(['author']);
    await other.as(http().post('/api/v1/me/seller').send({ acceptTerms: true })).expect(200);
    await other.as(http().post('/api/v1/me/seller/listings').send({ courseId, priceCents: 1500 })).expect(409);
    await seller.as(http().post('/api/v1/me/seller/listings').send({ courseId, priceCents: 50 })).expect(400);
    const listed = (await seller.as(http().post('/api/v1/me/seller/listings').send({ courseId, priceCents: 1500 })).expect(200)).body as SellerStatusDto;
    productId = listed.seller!.items[0].product!.id;
    expect(listed.seller!.items[0].product).toMatchObject({ status: 'pending', priceCents: 1500 });

    // En attente de validation : rien ne change encore pour les lecteurs.
    await lessonOf(null, 'l2').expect(200);
    expect((await http().get('/api/v1/marketplace').expect(200)).body.map((i: { productId: string }) => i.productId)).not.toContain(productId);

    await seller.as(http().get('/api/v1/admin/marketplace/products')).expect(403);
    await admin.as(http().post(`/api/v1/admin/marketplace/products/${productId}/review`).send({ decision: 'reject' })).expect(400);
    await admin.as(http().post(`/api/v1/admin/marketplace/products/${productId}/review`).send({ decision: 'publish' })).expect(204);
    await admin.as(http().post(`/api/v1/admin/marketplace/products/${productId}/review`).send({ decision: 'publish' })).expect(409);
    const { rows } = await pool.query(`SELECT action, metadata FROM platform.audit_log WHERE target_id = $1 ORDER BY created_at`, [productId]);
    expect(rows.map((r) => r.action)).toEqual(['marketplace.listing_saved', 'marketplace.listing_publish']);
    expect(rows[1].metadata.earlyAccess).toBe(1);
  });

  it('cours en vente : aperçu, leçons réservées, accès gardé par les premiers lecteurs, auteur seul à le modifier', async () => {
    const catalog = (await http().get('/api/v1/marketplace').expect(200)).body;
    expect(catalog).toContainEqual(expect.objectContaining({ productId, kind: 'course', slug: courseSlug, lessons: 3, priceCents: 1500, seller: 'Sacha M.' }));

    const visitor = (await http().get(`/api/v1/learning/courses/${courseSlug}`).expect(200)).body as CourseDetail;
    expect(visitor.sale).toMatchObject({ productId, priceCents: 1500, onSale: true, hasAccess: null, paymentEnabled: true });
    expect(visitor.modules.flatMap((m) => m.lessons.map((l) => l.paywalled))).toEqual([false, true, true]);
    await lessonOf(null, 'l1').expect(200);
    const locked = await lessonOf(null, 'l2').expect(402);
    expect(locked.body).toMatchObject({ courseSlug, priceCents: 1500 });

    const stranger = await member();
    await lessonOf(stranger, 'l3').expect(402);
    const l2 = (await lessonOf(early, 'l2').expect(200)).body;
    expect(l2.contentMd).toContain('Contenu payant');
    await lessonOf(seller, 'l3').expect(200);
    await lessonOf(reviewer, 'l3').expect(200);

    // Un autre auteur ne peut plus en ouvrir une révision (il lirait tout le contenu).
    const other = await member(['author']);
    await other.as(http().post('/api/v1/editorial/revisions').send({ kind: 'course', from: courseSlug })).expect(403);
    const own = (await seller.as(http().post('/api/v1/editorial/revisions').send({ kind: 'course', from: courseSlug })).expect(201)).body.id;
    await seller.as(http().post(`/api/v1/editorial/revisions/${own}/withdraw`)).expect(200);

    // Il ne peut pas non plus entrer dans un parcours.
    const path = (await other.as(http().post('/api/v1/editorial/revisions').send({ kind: 'path' })).expect(201)).body.id;
    const saved = await other.as(http().put(`/api/v1/editorial/revisions/${path}`).send({
      slug: pathSlug, title: 'Parcours', summary: 'Test', career: 'sysadmin', difficulty: 'beginner', estHours: 2, courses: [courseSlug],
    })).expect(200);
    expect(saved.body.issues).toContainEqual(expect.objectContaining({ field: 'courses', message: expect.stringMatching(/marketplace/) }));
  });

  it('achat : renoncement à la rétractation, accès au paiement, part du vendeur, remboursement', async () => {
    const buyer = await member();
    await buyer.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({})).expect(400);
    await seller.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(409);
    await early.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(409);

    const res = await buyer.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(200);
    expect(res.body.url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    const args = stripe.calls.filter((c) => c.method === 'createCourseCheckout').at(-1)!.args as Record<string, any>;
    expect(args).toMatchObject({ amountCents: 1500, currency: 'EUR', name: 'Cours Cours vendu' });
    expect(args.successUrl).toMatch(new RegExp(`/cours/${courseSlug}\\?achat=ok$`));
    // Pas d'accès avant la confirmation de Stripe.
    await lessonOf(buyer, 'l2').expect(402);
    await pay(args.orderId);
    await pay(args.orderId); // rejoué : sans effet
    await lessonOf(buyer, 'l2').expect(200);
    expect(((await buyer.as(http().get(`/api/v1/learning/courses/${courseSlug}`)).expect(200)).body as CourseDetail).sale!.hasAccess).toBe(true);
    await buyer.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(409);

    const order = (await pool.query(`SELECT net_cents, share_pct, seller_cents, earning_status, withdrawal_waiver_at FROM billing.marketplace_orders WHERE id = $1`, [args.orderId])).rows[0];
    expect(order).toMatchObject({ net_cents: 1250, share_pct: '70.00', seller_cents: 875, earning_status: 'pending' });
    expect(order.withdrawal_waiver_at).toBeInstanceOf(Date);
    let st = await sellerStatus();
    expect(st.seller).toMatchObject({ sales: 1, pendingCents: 875, availableCents: 0 });
    expect(st.seller!.recentSales[0]).toMatchObject({ kind: 'course', title: 'Cours vendu', amountCents: 1500, sellerCents: 875, status: 'pending', refunded: false });
    expect(JSON.stringify(st)).not.toContain(buyer.id);

    // Remboursement total : l'accès se ferme, la part du vendeur est annulée.
    await webhook(stripeEvent('charge.refunded', { id: 'ch_course', object: 'charge', payment_intent: `pi_${args.orderId}`, refunded: true })).expect(200);
    await lessonOf(buyer, 'l2').expect(402);
    st = await sellerStatus();
    expect(st.seller).toMatchObject({ sales: 0, pendingCents: 0 });
    expect(st.seller!.recentSales[0]).toMatchObject({ status: 'void', refunded: true });
  });

  it('versements au vendeur par Stripe Connect, déclaration annuelle des ventes', async () => {
    const buyers = await Promise.all([member(), member(), member(), member()]);
    for (const b of buyers) await buy(b);
    await pool.query(`UPDATE billing.marketplace_orders SET available_at = now() - interval '1 day' WHERE seller_id = $1 AND earning_status = 'pending'`, [seller.id]);
    const row = async () => ((await admin.as(http().get('/api/v1/admin/marketplace/sellers')).expect(200)).body as AdminSellerDto[]).find((s) => s.userId === seller.id)!;
    expect(await row()).toMatchObject({ sales: 4, availableCents: 3500, payoutsEnabled: false });

    expect((await admin.as(http().post(`/api/v1/admin/marketplace/sellers/${seller.id}/payouts`)).expect(409)).body.message).toMatch(/coordonnées/);
    expect((await seller.as(http().post('/api/v1/me/seller/connect')).expect(200)).body.url).toMatch(/connect\.stripe\.test\/setup/);
    const link = stripe.calls.filter((c) => c.method === 'connectOnboardingLink').at(-1)!.args as Record<string, string>;
    expect(link.returnUrl).toMatch(/\/vendre\?versements=retour$/);
    expect((await admin.as(http().post(`/api/v1/admin/marketplace/sellers/${seller.id}/payouts`)).expect(200)).body).toEqual({ amountCents: 3500 });
    expect(await row()).toMatchObject({ availableCents: 0, paidCents: 3500, payoutInProgress: false });

    const year = new Date().getUTCFullYear();
    const report = (await admin.as(http().get(`/api/v1/admin/marketplace/sales-report?year=${year}`)).expect(200)).body as SalesReportRowDto[];
    const mine = report.find((r) => r.sellerId === seller.id)!;
    expect(mine).toMatchObject({ sales: 4, feesCents: 4 * (1250 - 875), paidOutCents: 3500 });
    expect(mine.quarterCents.reduce((a, b) => a + b, 0)).toBe(6000);
    await seller.as(http().get(`/api/v1/admin/marketplace/sales-report?year=${year}`)).expect(403);
  });

  it('vendeur suspendu, accès offert, paiement fermé', async () => {
    await admin.as(http().patch(`/api/v1/admin/marketplace/sellers/${seller.id}`).send({ status: 'suspended' })).expect(204);
    expect((await http().get('/api/v1/marketplace').expect(200)).body.map((i: { productId: string }) => i.productId)).not.toContain(productId);
    const late = await member();
    await late.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(409);
    await admin.as(http().patch(`/api/v1/admin/marketplace/sellers/${seller.id}`).send({ status: 'active' })).expect(204);

    await admin.as(http().post(`/api/v1/admin/marketplace/products/${productId}/gifts`).send({ email: late.email })).expect(204);
    await admin.as(http().post(`/api/v1/admin/marketplace/products/${productId}/gifts`).send({ email: late.email })).expect(409);
    await lessonOf(late, 'l3').expect(200);

    const closed = Object.create(stripe) as OfflineStripe;
    Object.defineProperty(closed, 'enabled', { value: false });
    const { app: shut, tokenFor: tf } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(closed));
    try {
      const token = await tf();
      const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
      users.push((await as(request(shut.getHttpServer()).get('/api/v1/me')).expect(200)).body.id);
      await as(request(shut.getHttpServer()).post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(503);
      expect((await request(shut.getHttpServer()).get(`/api/v1/learning/courses/${courseSlug}`).expect(200)).body.sale.paymentEnabled).toBe(false);
    } finally {
      await shut.close();
    }
  });

  it('RGPD : export des achats et des ventes ; effacement du vendeur sans retirer l’accès des acheteurs', async () => {
    const buyer = await member();
    await buy(buyer);
    const bought = (await buyer.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(bought.achatsMarketplace).toEqual([expect.objectContaining({ type: 'cours', titre: 'Cours vendu', status: 'paid' })]);
    expect(bought.accesMarketplace).toEqual([expect.objectContaining({ source: 'purchase' })]);
    const sold = (await seller.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(sold.vendeur).toHaveLength(1);
    expect(sold.ventes.length).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(sold.ventes)).not.toContain(buyer.id);

    await seller.as(http().post('/api/v1/me/privacy/erasure').send({ confirmation: 'SUPPRIMER' })).expect(200);
    await pool.query(`UPDATE iam.users SET deletion_due_at = now() - interval '1 second' WHERE id = $1`, [seller.id]);
    await app.get(PrivacyService).eraseDue(new Date());
    expect((await pool.query(`SELECT status FROM billing.marketplace_products WHERE id = $1`, [productId])).rows[0].status).toBe('retired');
    expect((await pool.query(`SELECT status FROM billing.sellers WHERE user_id = $1`, [seller.id])).rows[0].status).toBe('closed');
    expect((await pool.query(`SELECT count(*)::int AS n FROM billing.marketplace_orders WHERE seller_id = $1 AND earning_status = 'pending'`, [seller.id])).rows[0].n).toBe(0);
    // Le compte Stripe du vendeur reste lié : les ventes se déclarent (DAC7).
    expect((await pool.query(`SELECT count(*)::int AS n FROM billing.payout_accounts WHERE user_id = $1`, [seller.id])).rows[0].n).toBe(1);
    // Retiré de la vente : l'acheteur garde l'accès, plus personne ne peut acheter.
    await lessonOf(buyer, 'l3').expect(200);
    const after = (await http().get(`/api/v1/learning/courses/${courseSlug}`).expect(200)).body as CourseDetail;
    expect(after.sale).toMatchObject({ onSale: false });
    const late = await member();
    await late.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(409);

    await buyer.as(http().post('/api/v1/me/privacy/erasure').send({ confirmation: 'SUPPRIMER' })).expect(200);
    await pool.query(`UPDATE iam.users SET deletion_due_at = now() - interval '1 second' WHERE id = $1`, [buyer.id]);
    await app.get(PrivacyService).eraseDue(new Date());
    expect((await pool.query(`SELECT count(*)::int AS n FROM billing.marketplace_access WHERE user_id = $1`, [buyer.id])).rows[0].n).toBe(0);
    expect((await pool.query(`SELECT count(*)::int AS n FROM billing.marketplace_orders WHERE buyer_id = $1`, [buyer.id])).rows[0].n).toBe(1);
  });
});
