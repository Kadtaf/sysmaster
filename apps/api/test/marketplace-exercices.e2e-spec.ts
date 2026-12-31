import { INestApplication } from '@nestjs/common';
import type { MarketplaceItemDto, PracticeQuizDto, QuizAttemptResultDto, QuizContent, SellerStatusDto } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { PaymentGateway } from '../src/modules/billing/application/ports';
import { NOT_SOLD } from '../src/modules/assessment/infrastructure/bank.sql';
import { createTestApp, newIdentity } from './helpers/test-app';
import { OfflineStripe, signedWebhook, stripeEvent } from './helpers/offline-stripe';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

/** Packs d'exercices sur la marketplace (docs/03 §2.11) : la première question en aperçu, le reste à l'achat. */
describeDb('Marketplace : packs d’exercices (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const stripe = new OfflineStripe();
  const users: string[] = [];
  const stamp = Date.now().toString(36);
  const quizSlug = `pack-vendu-${stamp}`;
  const http = () => request(app.getHttpServer());
  const webhook = (event: object) => {
    const { payload, signature } = signedWebhook(event);
    return http().post('/api/v1/billing/webhook').set('content-type', 'application/json').set('stripe-signature', signature).send(payload);
  };

  async function member(roles = ['learner'], name = 'Camille Roux') {
    const token = await tokenFor({ ...newIdentity(), name }, roles);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    const me = (await as(http().get('/api/v1/me')).expect(200)).body as { id: string; email: string };
    users.push(me.id);
    return { id: me.id, email: me.email, as };
  }
  type Member = Awaited<ReturnType<typeof member>>;
  let seller: Member, reviewer: Member, admin: Member, early: Member;
  let quizId: string;
  let productId: string;

  const question = (n: number) => ({
    type: 'single' as const, promptMd: `Question ${n} : quelle option ?`, difficulty: 'intermediate' as const, generatedByAi: false,
    choices: [{ id: 'a', text: 'Bonne' }, { id: 'b', text: 'Fausse' }, { id: 'c', text: 'Autre' }, { id: 'd', text: 'Encore' }],
    answer: ['a'], explanation: `Explication payante ${n} : a est juste, les autres non.`,
  });
  const content = (): QuizContent => ({ slug: quizSlug, title: 'Pack vendu', platform: 'linux', commandSlug: null, practiceOnly: false, questions: [1, 2, 3].map(question) });
  const quizOf = async (who: Member | null) => {
    const r = http().get(`/api/v1/quizzes/${quizSlug}`);
    return (await (who ? who.as(r) : r).expect(200)).body as PracticeQuizDto;
  };
  const attempt = async (who: Member | null, q: PracticeQuizDto) => {
    const r = http().post(`/api/v1/quizzes/${quizSlug}/attempts`).send({ answers: Object.fromEntries(q.questions.map((x) => [x.id, ['a']])) });
    return (await (who ? who.as(r) : r).expect(200)).body as QuizAttemptResultDto;
  };
  const sellerStatus = async () => (await seller.as(http().get('/api/v1/me/seller')).expect(200)).body as SellerStatusDto;

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(stripe)));
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    [seller, reviewer, admin, early] = await Promise.all([member(['author'], 'Sacha Moreau'), member(['reviewer']), member(['admin']), member()]);
    const draft = (await seller.as(http().post('/api/v1/editorial/revisions').send({ kind: 'quiz' })).expect(201)).body.id;
    const saved = await seller.as(http().put(`/api/v1/editorial/revisions/${draft}`).send(content())).expect(200);
    expect(saved.body.issues).toEqual([]);
    await seller.as(http().post(`/api/v1/editorial/revisions/${draft}/submit`)).expect(200);
    await reviewer.as(http().post(`/api/v1/editorial/revisions/${draft}/review`).send({ decision: 'approve' })).expect(200);
    quizId = (await pool.query(`SELECT id FROM assessment.quizzes WHERE slug = $1`, [quizSlug])).rows[0].id;
  });
  afterAll(async () => {
    const products = `SELECT id FROM billing.marketplace_products WHERE quiz_id = $1`;
    await pool.query(`DELETE FROM billing.marketplace_access WHERE product_id IN (${products})`, [quizId]);
    await pool.query(`DELETE FROM billing.marketplace_orders WHERE product_id IN (${products})`, [quizId]);
    await pool.query(`DELETE FROM billing.marketplace_products WHERE quiz_id = $1`, [quizId]);
    await pool.query(`DELETE FROM billing.sellers WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.invoices WHERE customer_id IN (SELECT id FROM billing.customers WHERE user_id = ANY($1::uuid[]))`, [users]);
    await pool.query(`DELETE FROM billing.customers WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM assessment.attempts WHERE quiz_id = $1`, [quizId]);
    await pool.query(`DELETE FROM editorial.revisions WHERE quiz_id = $1`, [quizId]);
    await pool.query(`DELETE FROM assessment.questions WHERE id IN (SELECT question_id FROM assessment.quiz_questions WHERE quiz_id = $1)`, [quizId]);
    await pool.query(`DELETE FROM assessment.quizzes WHERE id = $1`, [quizId]);
    await pool?.end();
    await app?.close();
  });

  const inBank = async () =>
    (await pool.query(
      `SELECT count(*)::int AS n FROM assessment.questions x JOIN assessment.quiz_questions qq ON qq.question_id = x.id
        WHERE qq.quiz_id = $1 AND x.reviewed AND ${NOT_SOLD}`,
      [quizId],
    )).rows[0].n as number;

  it('mise en vente d’un quiz écrit par le vendeur ; ses questions quittent la banque d’examen', async () => {
    // Le quiz était libre : une personne l'a déjà fait, elle gardera l'accès.
    await attempt(early, await quizOf(early));
    expect(await inBank()).toBe(3);

    await seller.as(http().post('/api/v1/me/seller').send({ acceptTerms: true })).expect(200);
    expect((await sellerStatus()).seller!.items).toContainEqual(expect.objectContaining({ kind: 'quiz', id: quizId, slug: quizSlug, product: null }));
    const linked = (await pool.query(`SELECT target_id FROM kb.command_links WHERE target_type = 'quiz' LIMIT 1`)).rows[0];
    if (linked) {
      // Un quiz d'une fiche n'est pas le sien, et reste de toute façon ouvert à tous.
      await seller.as(http().post('/api/v1/me/seller/listings').send({ quizId: linked.target_id, priceCents: 500 })).expect(409);
    }
    const listed = (await seller.as(http().post('/api/v1/me/seller/listings').send({ quizId, priceCents: 500 })).expect(200)).body as SellerStatusDto;
    productId = listed.seller!.items.find((i) => i.id === quizId)!.product!.id;
    expect(await inBank()).toBe(0);
    await admin.as(http().post(`/api/v1/admin/marketplace/products/${productId}/review`).send({ decision: 'publish' })).expect(204);
    const audit = (await pool.query(`SELECT metadata FROM platform.audit_log WHERE target_id = $1 AND action = 'marketplace.listing_publish'`, [productId])).rows[0];
    expect(audit.metadata.earlyAccess).toBe(1);
  });

  it('pack en vente : première question en aperçu, correction réservée, catalogue, lien vers une fiche refusé', async () => {
    const catalog = (await http().get('/api/v1/marketplace').expect(200)).body as MarketplaceItemDto[];
    expect(catalog).toContainEqual(expect.objectContaining({ productId, kind: 'quiz', slug: quizSlug, topic: 'linux', difficulty: 'intermediate', questions: 3, priceCents: 500 }));

    const visitor = await quizOf(null);
    expect(visitor).toMatchObject({ questionCount: 3, sale: { productId, priceCents: 500, onSale: true, hasAccess: null } });
    expect(visitor.questions).toHaveLength(1);
    const preview = await attempt(null, visitor);
    expect(preview).toMatchObject({ total: 1, correctCount: 1, recorded: false });

    const stranger = await member();
    const locked = await quizOf(stranger);
    expect(locked.questions).toHaveLength(1);
    // Des réponses aux questions cachées ne révèlent rien : seule l'aperçu est corrigée.
    const all = await quizOf(seller);
    expect(all.questions).toHaveLength(3);
    const tried = await attempt(stranger, all);
    expect(tried).toMatchObject({ total: 1, recorded: false });
    expect(JSON.stringify(tried)).not.toContain('Explication payante 2');

    expect((await quizOf(early)).questions).toHaveLength(3);
    expect((await quizOf(reviewer)).questions).toHaveLength(3);

    // Un autre auteur ne peut pas en ouvrir une révision ; le vendeur ne peut pas le relier à une fiche.
    const other = await member(['author']);
    await other.as(http().post('/api/v1/editorial/revisions').send({ kind: 'quiz', from: quizSlug })).expect(403);
    const command = (await pool.query(`SELECT slug FROM kb.commands WHERE status = 'published' LIMIT 1`)).rows[0];
    if (command) {
      const own = (await seller.as(http().post('/api/v1/editorial/revisions').send({ kind: 'quiz', from: quizSlug })).expect(201)).body.id;
      const saved = await seller.as(http().put(`/api/v1/editorial/revisions/${own}`).send({ ...content(), commandSlug: command.slug })).expect(200);
      expect(saved.body.issues).toContainEqual(expect.objectContaining({ field: 'commandSlug', message: expect.stringMatching(/marketplace/) }));
      await seller.as(http().post(`/api/v1/editorial/revisions/${own}/withdraw`)).expect(200);
    }
  });

  it('achat : toutes les questions et leurs corrections ; remboursement : retour à l’aperçu', async () => {
    const buyer = await member();
    await buyer.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(200);
    const args = stripe.calls.filter((c) => c.method === 'createCourseCheckout').at(-1)!.args as Record<string, any>;
    expect(args).toMatchObject({ amountCents: 500, name: 'Exercices Pack vendu' });
    expect(args.successUrl).toMatch(new RegExp(`/quiz/${quizSlug}\\?achat=ok$`));

    await webhook(stripeEvent('checkout.session.completed', {
      id: `cs_course_${args.orderId}`, object: 'checkout.session', mode: 'payment', payment_status: 'paid', payment_intent: `pi_${args.orderId}`,
      customer: 'cus_x', amount_total: 500, total_details: { amount_tax: 83 }, metadata: { kind: 'course', purchase_id: args.orderId },
    })).expect(200);
    const full = await quizOf(buyer);
    expect(full.questions).toHaveLength(3);
    const result = await attempt(buyer, full);
    expect(result).toMatchObject({ total: 3, correctCount: 3, recorded: true });
    expect(JSON.stringify(result)).toContain('Explication payante 3');

    expect((await sellerStatus()).seller!.recentSales[0]).toMatchObject({ kind: 'quiz', title: 'Pack vendu', amountCents: 500, sellerCents: 291 });
    const exported = (await buyer.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(exported.achatsMarketplace).toEqual([expect.objectContaining({ type: 'exercices', titre: 'Pack vendu', status: 'paid' })]);

    await webhook(stripeEvent('charge.refunded', { id: 'ch_quiz', object: 'charge', payment_intent: `pi_${args.orderId}`, refunded: true })).expect(200);
    expect((await quizOf(buyer)).questions).toHaveLength(1);
  });
});
