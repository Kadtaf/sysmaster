import { INestApplication } from '@nestjs/common';
import type { AdminCouponDto } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { PaymentGateway } from '../src/modules/billing/application/ports';
import { createTestApp, newIdentity } from './helpers/test-app';
import { OfflineStripe, signedWebhook, stripeEvent } from './helpers/offline-stripe';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const CODE = 'LINUX-ADMIN'; // 79 € au catalogue
const tag = Date.now().toString(36).toUpperCase();

describeDb('Codes promo (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const stripe = new OfflineStripe();
  const users: string[] = [];
  const coupons: string[] = [];
  const http = () => request(app.getHttpServer());
  const webhook = (event: object) => {
    const { payload, signature } = signedWebhook(event);
    return http().post('/api/v1/billing/webhook').set('content-type', 'application/json').set('stripe-signature', signature).send(payload);
  };

  async function member(roles = ['learner']) {
    const identity = newIdentity();
    const token = await tokenFor(identity, roles);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    const id = (await as(http().get('/api/v1/me')).expect(200)).body.id as string;
    users.push(id);
    // Labs exigés par la certification, pour pouvoir l'acheter.
    await pool.query(
      `INSERT INTO labs.instances (template_id, user_id, status, score, expires_at, ended_at)
       SELECT t.id, $1, 'solved', 100, now(), now() FROM labs.lab_templates t
        JOIN assessment.certifications c ON t.slug = ANY(c.required_labs) WHERE c.code = $2`,
      [id, CODE],
    );
    return { id, as };
  }
  let admin: Awaited<ReturnType<typeof member>>;
  async function coupon(body: Record<string, unknown>) {
    const c = (await admin.as(http().post('/api/v1/admin/coupons').send(body)).expect(201)).body as AdminCouponDto;
    coupons.push(c.id);
    return c;
  }
  const lastCall = (method: string) => stripe.calls.filter((c) => c.method === method).at(-1)?.args as Record<string, any> | undefined;

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(stripe)));
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    admin = await member(['admin']);
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM billing.exam_purchases WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.coupon_redemptions WHERE coupon_id = ANY($1::uuid[])`, [coupons]);
    await pool.query(`DELETE FROM billing.coupons WHERE id = ANY($1::uuid[])`, [coupons]);
    await pool.query(`DELETE FROM labs.instances WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool?.end();
    await app?.close();
  });

  it('seuls les administrateurs gèrent les codes ; un code est unique et audité', async () => {
    const learner = await member();
    await learner.as(http().get('/api/v1/admin/coupons')).expect(403);
    await learner.as(http().post('/api/v1/admin/coupons').send({ code: `X${tag}`, percentOff: 10, appliesTo: ['exam'] })).expect(403);

    const c = await coupon({ code: `bienvenue-${tag}`, percentOff: 15, appliesTo: ['exam'] });
    expect(c).toMatchObject({ code: `BIENVENUE-${tag}`, percentOff: 15, appliesTo: ['exam'], active: true, redemptions: 0, maxRedemptions: null });
    await admin.as(http().post('/api/v1/admin/coupons').send({ code: `BIENVENUE-${tag}`, percentOff: 50, appliesTo: ['exam'] })).expect(409);
    await admin.as(http().post('/api/v1/admin/coupons').send({ code: 'a b', percentOff: 10, appliesTo: ['exam'] })).expect(400);
    await admin.as(http().post('/api/v1/admin/coupons').send({ code: `Z${tag}`, percentOff: 0, appliesTo: ['exam'] })).expect(400);
    expect((await admin.as(http().get('/api/v1/admin/coupons')).expect(200)).body.map((x: AdminCouponDto) => x.code)).toContain(c.code);
    const { rows } = await pool.query(`SELECT action FROM platform.audit_log WHERE target_id = $1`, [c.code]);
    expect(rows).toEqual([{ action: 'billing.coupon_created' }]);
  });

  it('examen : remise ajoutée à celle de l’offre, une seule utilisation par compte', async () => {
    const c = await coupon({ code: `EXAM20-${tag}`, percentOff: 20, appliesTo: ['exam'] });
    const me = await member();
    expect((await me.as(http().get(`/api/v1/me/billing/coupons/exam20-${tag}?for=exam`)).expect(200)).body)
      .toEqual({ code: c.code, percentOff: 20, appliesTo: ['exam'], subscriptionMonths: 1 });
    const wrongUse = await me.as(http().get(`/api/v1/me/billing/coupons/${c.code}?for=subscription`)).expect(409);
    expect(wrongUse.body.message).toMatch(/abonnements/);

    const res = await me.as(http().post(`/api/v1/certifications/${CODE}/purchase`).send({ couponCode: c.code })).expect(200);
    expect(lastCall('createExamCheckout')).toMatchObject({ userId: me.id, amountCents: 6320 });
    const purchaseId = res.body.url.split('cs_exam_')[1];
    expect((await pool.query(`SELECT coupon_pct, amount_cents FROM billing.exam_purchases WHERE id = $1`, [purchaseId])).rows[0])
      .toEqual({ coupon_pct: 20, amount_cents: 6320 });
    // L'utilisation n'est notée qu'au paiement.
    expect((await admin.as(http().get('/api/v1/admin/coupons')).expect(200)).body.find((x: AdminCouponDto) => x.id === c.id).redemptions).toBe(0);
    await webhook(stripeEvent('checkout.session.completed', {
      id: `cs_exam_${purchaseId}`, object: 'checkout.session', mode: 'payment', payment_status: 'paid', payment_intent: `pi_${purchaseId}`,
      customer: 'cus_x', metadata: { kind: 'exam', purchase_id: purchaseId },
    })).expect(200);
    expect((await admin.as(http().get('/api/v1/admin/coupons')).expect(200)).body.find((x: AdminCouponDto) => x.id === c.id).redemptions).toBe(1);
    const again = await me.as(http().get(`/api/v1/me/billing/coupons/${c.code}?for=exam`)).expect(409);
    expect(again.body.message).toMatch(/déjà utilisé/);

    // RGPD : visible dans l'export.
    const exported = (await me.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(exported.codesPromo).toEqual([expect.objectContaining({ code: c.code, percent_off: 20, kind: 'exam' })]);
  });

  it('examen offert à 100 % : payé tout de suite, sans Stripe ; plafond, fin et désactivation respectés', async () => {
    const c = await coupon({ code: `PARTENAIRE-${tag}`, percentOff: 100, appliesTo: ['exam'], maxRedemptions: 1 });
    const first = await member();
    const before = stripe.calls.length;
    const res = await first.as(http().post(`/api/v1/certifications/${CODE}/purchase`).send({ couponCode: c.code })).expect(200);
    expect(res.body.url).toMatch(/\?paiement=offert$/);
    expect(stripe.calls.length).toBe(before);
    expect((await pool.query(`SELECT status, amount_cents FROM billing.exam_purchases WHERE user_id = $1`, [first.id])).rows)
      .toEqual([{ status: 'paid', amount_cents: 0 }]);
    expect((await first.as(http().get(`/api/v1/certifications/${CODE}`)).expect(200)).body.me.paid).toBe(true);

    const second = await member();
    const full = await second.as(http().post(`/api/v1/certifications/${CODE}/purchase`).send({ couponCode: c.code })).expect(409);
    expect(full.body.message).toMatch(/nombre d’utilisations/);

    await admin.as(http().patch(`/api/v1/admin/coupons/${c.id}`).send({ maxRedemptions: null, expiresAt: new Date(Date.now() - 1000).toISOString() })).expect(200);
    expect((await second.as(http().get(`/api/v1/me/billing/coupons/${c.code}?for=exam`)).expect(409)).body.message).toMatch(/expiré/);
    await admin.as(http().patch(`/api/v1/admin/coupons/${c.id}`).send({ expiresAt: null, active: false })).expect(200);
    expect((await second.as(http().get(`/api/v1/me/billing/coupons/${c.code}?for=exam`)).expect(409)).body.message).toMatch(/n’existe pas/);
    await second.as(http().get(`/api/v1/me/billing/coupons/INCONNU-${tag}?for=exam`)).expect(409);
    await second.as(http().get(`/api/v1/me/billing/coupons/${c.code}?for=labs`)).expect(400);
  });

  it('abonnement : remise Stripe créée une fois, utilisation notée au paiement', async () => {
    const c = await coupon({ code: `PREMIUM-${tag}`, percentOff: 30, appliesTo: ['subscription'], subscriptionMonths: 3 });
    const me = await member();
    await me.as(http().post('/api/v1/me/billing/checkout').send({ plan: 'premium', couponCode: c.code })).expect(200);
    expect(lastCall('ensureCoupon')).toEqual({ stripeCouponId: `sysmaster-premium-${tag.toLowerCase()}`, code: c.code, percentOff: 30, months: 3 });
    expect(lastCall('createCheckout')).toMatchObject({ userId: me.id, coupon: { id: c.id, stripeCouponId: `sysmaster-premium-${tag.toLowerCase()}` } });

    const other = await member();
    const ensured = stripe.calls.filter((x) => x.method === 'ensureCoupon').length;
    await other.as(http().post('/api/v1/me/billing/checkout').send({ plan: 'premium', couponCode: c.code })).expect(200);
    expect(stripe.calls.filter((x) => x.method === 'ensureCoupon').length).toBe(ensured); // déjà créée

    const customer = (await pool.query(`SELECT stripe_customer_id FROM billing.customers WHERE user_id = $1`, [me.id])).rows[0].stripe_customer_id;
    await webhook(stripeEvent('checkout.session.completed', {
      id: `cs_sub_${tag}`, object: 'checkout.session', mode: 'subscription', customer, client_reference_id: me.id, metadata: { coupon_id: c.id },
    })).expect(200);
    expect((await pool.query(`SELECT kind FROM billing.coupon_redemptions WHERE coupon_id = $1 AND user_id = $2`, [c.id, me.id])).rows).toEqual([{ kind: 'subscription' }]);
    // Code d'examen refusé pour l'abonnement, sans appel à Stripe.
    const exam = await coupon({ code: `EXAMONLY-${tag}`, percentOff: 10, appliesTo: ['exam'] });
    await other.as(http().post('/api/v1/me/billing/checkout').send({ plan: 'pro', couponCode: exam.code })).expect(409);
  });
});
