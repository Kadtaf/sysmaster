import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import type { LabContent, LabDetailDto, LabSummaryDto, MarketplaceItemDto, SellerStatusDto } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { PaymentGateway } from '../src/modules/billing/application/ports';
import { createTestApp, newIdentity } from './helpers/test-app';
import { OfflineStripe, signedWebhook, stripeEvent } from './helpers/offline-stripe';

/** Lab de démonstration (le même que la graine 016, sous un autre identifiant). */
const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures/lab-identifiants.json'), 'utf8')) as LabContent;

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

/** Vente de labs sur la marketplace (docs/03 §2.11) : mêmes règles que les cours, la machine tient lieu de leçons. */
describeDb('Marketplace : labs (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const stripe = new OfflineStripe();
  const users: string[] = [];
  const stamp = Date.now().toString(36);
  const labSlug = `lab-vendu-${stamp}`;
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
  let labId: string;
  let productId: string;

  // Catégorie « cyber » : hors de l'offre gratuite, pour vérifier qu'un lab acheté n'en dépend pas.
  const content = (): LabContent => ({ ...fixture, slug: labSlug, title: 'Lab vendu', category: 'cyber' });
  const start = (who: Member) => who.as(http().post(`/api/v1/labs/${labSlug}/instances`));
  const sellerStatus = async () => (await seller.as(http().get('/api/v1/me/seller')).expect(200)).body as SellerStatusDto;

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(stripe)));
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    [seller, reviewer, admin, early] = await Promise.all([
      member(['author'], 'Sacha Moreau'), member(['reviewer']), member(['admin']), member(),
    ]);
    const draft = (await seller.as(http().post('/api/v1/editorial/revisions').send({ kind: 'lab' })).expect(201)).body.id;
    const saved = await seller.as(http().put(`/api/v1/editorial/revisions/${draft}`).send(content())).expect(200);
    expect(saved.body.issues).toEqual([]);
    await seller.as(http().post(`/api/v1/editorial/revisions/${draft}/submit`)).expect(200);
    await reviewer.as(http().post(`/api/v1/editorial/revisions/${draft}/review`).send({ decision: 'approve' })).expect(200);
    labId = (await pool.query(`SELECT id FROM labs.lab_templates WHERE slug = $1`, [labSlug])).rows[0].id;
  });
  afterAll(async () => {
    const products = `SELECT id FROM billing.marketplace_products WHERE lab_id = $1`;
    await pool.query(`DELETE FROM billing.marketplace_access WHERE product_id IN (${products})`, [labId]);
    await pool.query(`DELETE FROM billing.marketplace_orders WHERE product_id IN (${products})`, [labId]);
    await pool.query(`DELETE FROM billing.marketplace_products WHERE lab_id = $1`, [labId]);
    await pool.query(`DELETE FROM billing.sellers WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.invoices WHERE customer_id IN (SELECT id FROM billing.customers WHERE user_id = ANY($1::uuid[]))`, [users]);
    await pool.query(`DELETE FROM billing.customers WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM labs.instances WHERE template_id = $1`, [labId]);
    await pool.query(`DELETE FROM editorial.revisions WHERE lab_id = $1`, [labId]);
    await pool.query(`DELETE FROM labs.lab_templates WHERE id = $1`, [labId]);
    await pool?.end();
    await app?.close();
  });

  it('mise en vente d’un lab écrit par le vendeur ; jamais d’un lab exigé par une certification', async () => {
    // Le lab était libre : une personne l'a déjà ouvert (session écrite directement : la catégorie est hors de son offre).
    await pool.query(
      `INSERT INTO labs.instances (template_id, user_id, status, state, node_ref, expires_at, ended_at)
       SELECT id, $2, 'expired', simulation->'machine', 'simulation', now(), now() FROM labs.lab_templates WHERE id = $1`,
      [labId, early.id],
    );

    await seller.as(http().post('/api/v1/me/seller').send({ acceptTerms: true })).expect(200);
    const st = await sellerStatus();
    expect(st.seller!.items).toContainEqual(expect.objectContaining({ kind: 'lab', id: labId, slug: labSlug, product: null }));

    const required = (await pool.query(`SELECT t.id FROM labs.lab_templates t JOIN assessment.certifications c ON t.slug = ANY(c.required_labs) LIMIT 1`)).rows[0];
    if (required) {
      const refused = await seller.as(http().post('/api/v1/me/seller/listings').send({ labId: required.id, priceCents: 900 })).expect(409);
      expect(refused.body.message).toMatch(/certification/);
    }
    await seller.as(http().post('/api/v1/me/seller/listings').send({ labId, courseId: labId, priceCents: 900 })).expect(400);
    const listed = (await seller.as(http().post('/api/v1/me/seller/listings').send({ labId, priceCents: 900 })).expect(200)).body as SellerStatusDto;
    productId = listed.seller!.items.find((i) => i.id === labId)!.product!.id;
    await admin.as(http().post(`/api/v1/admin/marketplace/products/${productId}/review`).send({ decision: 'publish' })).expect(204);
    const audit = (await pool.query(`SELECT metadata FROM platform.audit_log WHERE target_id = $1 AND action = 'marketplace.listing_publish'`, [productId])).rows[0];
    expect(audit.metadata.earlyAccess).toBe(1);
    const admins = ((await admin.as(http().get('/api/v1/admin/marketplace/products')).expect(200)).body as { id: string; kind: string; slug: string }[]);
    expect(admins.find((p) => p.id === productId)).toMatchObject({ kind: 'lab', slug: labSlug });
  });

  it('lab en vente : énoncé public, machine réservée, catalogue, auteur seul à le modifier', async () => {
    const catalog = (await http().get('/api/v1/marketplace').expect(200)).body as MarketplaceItemDto[];
    expect(catalog).toContainEqual(expect.objectContaining({ productId, kind: 'lab', slug: labSlug, topic: 'cyber', lessons: null, ttlMinutes: 45, priceCents: 900, seller: 'Sacha M.' }));
    const labs = (await http().get('/api/v1/labs').expect(200)).body as LabSummaryDto[];
    expect(labs.find((l) => l.slug === labSlug)?.priceCents).toBe(900);

    const visitor = (await http().get(`/api/v1/labs/${labSlug}`).expect(200)).body as LabDetailDto;
    expect(visitor.briefMd).toContain('backup01');
    expect(visitor.sale).toMatchObject({ productId, priceCents: 900, onSale: true, hasAccess: null, paymentEnabled: true });
    const stranger = await member();
    expect(((await stranger.as(http().get(`/api/v1/labs/${labSlug}`)).expect(200)).body as LabDetailDto).sale!.hasAccess).toBe(false);
    const locked = await start(stranger).expect(402);
    expect(locked.body).toMatchObject({ labSlug, priceCents: 900 });

    await start(early).expect(200);
    await start(seller).expect(200);
    await start(reviewer).expect(200);

    const other = await member(['author']);
    await other.as(http().post('/api/v1/editorial/revisions').send({ kind: 'lab', from: labSlug })).expect(403);
  });

  it('achat : machine ouverte au paiement, hors plafonds de l’offre ; remboursement : session fermée', async () => {
    const buyer = await member();
    await buyer.as(http().post(`/api/v1/marketplace/products/${productId}/checkout`).send({ withdrawalWaiver: true })).expect(200);
    const args = stripe.calls.filter((c) => c.method === 'createCourseCheckout').at(-1)!.args as Record<string, any>;
    expect(args).toMatchObject({ amountCents: 900, name: 'Lab Lab vendu' });
    expect(args.successUrl).toMatch(new RegExp(`/labs/${labSlug}\\?achat=ok$`));
    await start(buyer).expect(402);

    await webhook(stripeEvent('checkout.session.completed', {
      id: `cs_course_${args.orderId}`, object: 'checkout.session', mode: 'payment', payment_status: 'paid', payment_intent: `pi_${args.orderId}`,
      customer: 'cus_x', amount_total: 900, total_details: { amount_tax: 150 }, metadata: { kind: 'course', purchase_id: args.orderId },
    })).expect(200);
    // Catégorie hors de l'offre gratuite : le lab acheté s'ouvre quand même.
    const session = (await start(buyer).expect(200)).body as { id: string };
    await buyer.as(http().post(`/api/v1/lab-instances/${session.id}/commands`).send({ command: 'ls -l /etc/sauvegarde' })).expect(200);

    const st = await sellerStatus();
    expect(st.seller!.recentSales[0]).toMatchObject({ kind: 'lab', title: 'Lab vendu', amountCents: 900, sellerCents: 525 });
    const exported = (await buyer.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(exported.achatsMarketplace).toEqual([expect.objectContaining({ type: 'lab', titre: 'Lab vendu', status: 'paid' })]);

    await webhook(stripeEvent('charge.refunded', { id: 'ch_lab', object: 'charge', payment_intent: `pi_${args.orderId}`, refunded: true })).expect(200);
    await buyer.as(http().post(`/api/v1/lab-instances/${session.id}/commands`).send({ command: 'ls' })).expect(402);
    await start(buyer).expect(402);
  });
});
