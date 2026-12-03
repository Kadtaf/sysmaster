import { INestApplication } from '@nestjs/common';
import type { AdminAffiliateDto, AffiliateStatusDto } from '@sysmaster/contracts';
import { Pool } from 'pg';
import request from 'supertest';
import { PaymentGateway } from '../src/modules/billing/application/ports';
import { PrivacyService } from '../src/modules/privacy/application/privacy.service';
import { createTestApp, newIdentity } from './helpers/test-app';
import { OfflineStripe, signedWebhook, stripeEvent } from './helpers/offline-stripe';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('Affiliation (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const stripe = new OfflineStripe();
  const users: string[] = [];
  const http = () => request(app.getHttpServer());
  const webhook = (event: object) => {
    const { payload, signature } = signedWebhook(event);
    return http().post('/api/v1/billing/webhook').set('content-type', 'application/json').set('stripe-signature', signature).send(payload);
  };

  async function member(roles = ['learner'], name = 'Camille Martin') {
    const identity = { ...newIdentity(), name };
    const token = await tokenFor(identity, roles);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    const id = (await as(http().get('/api/v1/me')).expect(200)).body.id as string;
    users.push(id);
    return { id, as };
  }
  let admin: Awaited<ReturnType<typeof member>>;

  async function affiliate() {
    const a = await member();
    const st = (await a.as(http().post('/api/v1/me/affiliate').send({ acceptTerms: true })).expect(200)).body as AffiliateStatusDto;
    return { ...a, code: st.affiliate!.code };
  }
  /** Filleul avec un client Stripe, pour recevoir ses factures. */
  async function referred(code: string) {
    const f = await member(['learner'], 'Alex Dupont');
    await f.as(http().post('/api/v1/me/referral').send({ code })).expect(204);
    const customer = `cus_aff_${f.id.slice(0, 8)}`;
    await pool.query(`INSERT INTO billing.customers (user_id, stripe_customer_id) VALUES ($1, $2)`, [f.id, customer]);
    return { ...f, customer };
  }
  let inv = 0;
  const invoicePaid = (customer: string, o: { amount?: number; reason?: string; created?: number } = {}) => {
    const id = `in_aff_${Date.now()}_${++inv}`;
    const created = o.created ?? Math.floor(Date.now() / 1000);
    return {
      id,
      res: webhook(stripeEvent('invoice.paid', {
        id, object: 'invoice', customer, status: 'paid', amount_paid: o.amount ?? 1999, amount_due: o.amount ?? 1999,
        total_excluding_tax: o.amount ?? 1999, currency: 'eur', hosted_invoice_url: null, invoice_pdf: null, created,
        billing_reason: o.reason ?? 'subscription_create',
      }, created)),
    };
  };
  const adminRow = async (id: string) =>
    ((await admin.as(http().get('/api/v1/admin/affiliates')).expect(200)).body as AdminAffiliateDto[]).find((a) => a.id === id)!;
  const affiliateId = async (userId: string) =>
    (await pool.query(`SELECT id FROM billing.affiliates WHERE user_id = $1`, [userId])).rows[0].id as string;

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(stripe)));
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    admin = await member(['admin']);
  });
  afterAll(async () => {
    const aff = `SELECT id FROM billing.affiliates WHERE user_id = ANY($1::uuid[])`;
    await pool.query(`DELETE FROM billing.affiliate_commissions WHERE affiliate_id IN (${aff})`, [users]);
    await pool.query(`DELETE FROM billing.affiliate_payouts WHERE affiliate_id IN (${aff})`, [users]);
    await pool.query(`DELETE FROM billing.referrals WHERE affiliate_id IN (${aff})`, [users]);
    await pool.query(`DELETE FROM billing.payout_accounts WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.affiliates WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM billing.invoices WHERE customer_id IN (SELECT id FROM billing.customers WHERE user_id = ANY($1::uuid[]))`, [users]);
    await pool.query(`DELETE FROM billing.subscriptions WHERE customer_id IN (SELECT id FROM billing.customers WHERE user_id = ANY($1::uuid[]))`, [users]);
    await pool.query(`DELETE FROM billing.customers WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool?.end();
    await app?.close();
  });

  it('adhésion : conditions acceptées, une seule fois, code stable ; règles publiques', async () => {
    const program = (await http().get('/api/v1/affiliate-program').expect(200)).body;
    expect(program).toMatchObject({ paymentEnabled: true, commissionPct: 20, months: 12, holdDays: 30, minPayoutCents: 5000, claimWindowDays: 30 });

    const a = await member();
    expect((await a.as(http().get('/api/v1/me/affiliate')).expect(200)).body.affiliate).toBeNull();
    await a.as(http().post('/api/v1/me/affiliate').send({})).expect(400);
    const first = (await a.as(http().post('/api/v1/me/affiliate').send({ acceptTerms: true })).expect(200)).body.affiliate;
    expect(first).toMatchObject({ status: 'active', commissionPct: 20, referrals: 0, availableCents: 0, connected: false });
    expect(first.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const again = (await a.as(http().post('/api/v1/me/affiliate').send({ acceptTerms: true })).expect(200)).body.affiliate;
    expect(again.code).toBe(first.code);
    await http().get('/api/v1/me/affiliate').expect(401);
  });

  it('invitation : nom abrégé seulement ; refusée à soi-même, deux fois, ou après abonnement', async () => {
    const a = await affiliate();
    expect((await http().get(`/api/v1/invitations/${a.code.toLowerCase()}`).expect(200)).body).toEqual({ code: a.code, valid: true, invitedBy: 'Camille M.' });
    expect((await http().get('/api/v1/invitations/ZZZZZZZZ').expect(200)).body).toMatchObject({ valid: false, invitedBy: null });

    await a.as(http().post('/api/v1/me/referral').send({ code: a.code })).expect(409);
    const f = await member();
    await f.as(http().post('/api/v1/me/referral').send({ code: 'ZZZZZZZZ' })).expect(409);
    await f.as(http().post('/api/v1/me/referral').send({ code: a.code })).expect(204);
    const second = await affiliate();
    const res = await f.as(http().post('/api/v1/me/referral').send({ code: second.code })).expect(409);
    expect(res.body.message).toMatch(/déjà accepté/);

    // Déjà abonné (même résilié depuis) : l'invitation vise les nouveaux clients.
    const sub = await member();
    const cust = (await pool.query(`INSERT INTO billing.customers (user_id, stripe_customer_id) VALUES ($1, $2) RETURNING id`, [sub.id, `cus_aff_s_${sub.id.slice(0, 8)}`])).rows[0].id;
    await pool.query(`INSERT INTO billing.subscriptions (customer_id, plan_code, status) VALUES ($1, 'premium', 'canceled')`, [cust]);
    expect((await sub.as(http().post('/api/v1/me/referral').send({ code: a.code })).expect(409)).body.message).toMatch(/jamais abonnées/);

    // Compte trop ancien.
    const old = await member();
    await pool.query(`UPDATE iam.users SET created_at = now() - interval '40 days' WHERE id = $1`, [old.id]);
    expect((await old.as(http().post('/api/v1/me/referral').send({ code: a.code })).expect(409)).body.message).toMatch(/30 jours/);

    // Le filleul ne paraît que dans le nombre, jamais par son nom.
    const st = (await a.as(http().get('/api/v1/me/affiliate')).expect(200)).body as AffiliateStatusDto;
    expect(st.affiliate).toMatchObject({ referrals: 1, converted: 0 });
    expect(JSON.stringify(st)).not.toContain(f.id);
  });

  it('commissions : factures d’abonnement payées du filleul, une par facture ; le reste est ignoré', async () => {
    const a = await affiliate();
    const f = await referred(a.code);
    const id = await affiliateId(a.id);

    const paid = invoicePaid(f.customer);
    await paid.res.expect(200);
    // Même facture rejouée sous un autre événement : pas de seconde commission.
    await webhook(stripeEvent('invoice.paid', {
      id: paid.id, object: 'invoice', customer: f.customer, status: 'paid', amount_paid: 1999, amount_due: 1999, total_excluding_tax: 1999,
      currency: 'eur', hosted_invoice_url: null, invoice_pdf: null, created: Math.floor(Date.now() / 1000), billing_reason: 'subscription_create',
    })).expect(200);
    await invoicePaid(f.customer, { reason: 'manual' }).res.expect(200);

    const { rows } = await pool.query(`SELECT base_cents, amount_cents, status, currency FROM billing.affiliate_commissions WHERE affiliate_id = $1`, [id]);
    expect(rows).toEqual([{ base_cents: 1999, amount_cents: 399, status: 'pending', currency: 'EUR' }]);
    const st = (await a.as(http().get('/api/v1/me/affiliate')).expect(200)).body.affiliate;
    expect(st).toMatchObject({ referrals: 1, converted: 1, pendingCents: 399, availableCents: 0 });
    expect(st.commissions).toEqual([expect.objectContaining({ amountCents: 399, status: 'pending' })]);

    // Affilié suspendu : plus rien ne s'ajoute.
    await admin.as(http().patch(`/api/v1/admin/affiliates/${id}`).send({ status: 'suspended' })).expect(204);
    await invoicePaid(f.customer, { reason: 'subscription_cycle' }).res.expect(200);
    expect((await pool.query(`SELECT count(*)::int AS n FROM billing.affiliate_commissions WHERE affiliate_id = $1`, [id])).rows[0].n).toBe(1);
    expect((await http().get(`/api/v1/invitations/${a.code}`).expect(200)).body.valid).toBe(false);
  });

  it('administration : réservée, journalisée ; annulation et versement par Stripe Connect', async () => {
    const a = await affiliate();
    const id = await affiliateId(a.id);
    await a.as(http().get('/api/v1/admin/affiliates')).expect(403);
    await a.as(http().post(`/api/v1/admin/affiliates/${id}/payouts`)).expect(403);

    // Taux propre à cet affilié.
    await admin.as(http().patch(`/api/v1/admin/affiliates/${id}`).send({ commissionPct: 30 })).expect(204);
    await admin.as(http().patch(`/api/v1/admin/affiliates/${id}`).send({ commissionPct: 60 })).expect(400);
    const f = await referred(a.code);
    for (let i = 0; i < 3; i++) await invoicePaid(f.customer, { amount: 10000, reason: i ? 'subscription_cycle' : 'subscription_create' }).res.expect(200);
    // Délai de remboursement écoulé.
    await pool.query(`UPDATE billing.affiliate_commissions SET available_at = now() - interval '1 day' WHERE affiliate_id = $1`, [id]);
    expect(await adminRow(id)).toMatchObject({ commissionPct: 30, availableCents: 9000, referrals: 1, converted: 1 });

    // Une commission annulée (remboursement) sort du solde.
    const commissions = (await admin.as(http().get(`/api/v1/admin/affiliates/${id}/commissions`)).expect(200)).body;
    expect(commissions).toHaveLength(3);
    await admin.as(http().post(`/api/v1/admin/affiliate-commissions/${commissions[0].id}/void`).send({ reason: 'Remboursé' })).expect(204);
    await admin.as(http().post(`/api/v1/admin/affiliate-commissions/${commissions[0].id}/void`).send({ reason: 'Remboursé' })).expect(409);
    expect((await adminRow(id)).availableCents).toBe(6000);

    // Pas de coordonnées de versement : refusé.
    expect((await admin.as(http().post(`/api/v1/admin/affiliates/${id}/payouts`)).expect(409)).body.message).toMatch(/coordonnées/);
    const link = (await a.as(http().post('/api/v1/me/affiliate/connect')).expect(200)).body.url;
    expect(link).toMatch(/^https:\/\/connect\.stripe\.test\/setup\/acct_e2e_/);
    const onboarding = stripe.calls.filter((c) => c.method === 'connectOnboardingLink').at(-1)!.args as Record<string, string>;
    expect(onboarding.returnUrl).toMatch(/\/affiliation\?versements=retour$/);
    // Compte complété chez Stripe : relu à la consultation.
    expect((await a.as(http().get('/api/v1/me/affiliate')).expect(200)).body.affiliate).toMatchObject({ connected: true, payoutsEnabled: true });
    expect((await a.as(http().post('/api/v1/me/affiliate/connect')).expect(200)).body.url).toMatch(/\/express\//);

    // Panne réseau au virement : le versement reste en cours, puis se reprend avec le même identifiant.
    stripe.transferError = new Error('socket hang up');
    await admin.as(http().post(`/api/v1/admin/affiliates/${id}/payouts`)).expect(503);
    expect(await adminRow(id)).toMatchObject({ payoutInProgress: true, availableCents: 0 });
    stripe.transferError = null;
    expect((await admin.as(http().post(`/api/v1/admin/affiliates/${id}/payouts`)).expect(200)).body).toEqual({ amountCents: 6000 });
    const transfers = stripe.calls.filter((c) => c.method === 'transfer').slice(-2).map((c) => c.args as Record<string, unknown>);
    expect(transfers[0].payoutId).toBe(transfers[1].payoutId);
    expect(transfers[1]).toMatchObject({ amountCents: 6000, currency: 'EUR' });
    expect(await adminRow(id)).toMatchObject({ payoutInProgress: false, availableCents: 0, paidCents: 6000 });
    // Plus rien à verser.
    await admin.as(http().post(`/api/v1/admin/affiliates/${id}/payouts`)).expect(409);

    // Refus net de Stripe : le versement échoue et le solde redevient versable.
    await invoicePaid(f.customer, { amount: 20000, reason: 'subscription_cycle' }).res.expect(200);
    await pool.query(`UPDATE billing.affiliate_commissions SET available_at = now() - interval '1 day' WHERE affiliate_id = $1 AND status = 'pending'`, [id]);
    stripe.transferError = Object.assign(new Error('Insufficient funds'), { type: 'StripeInvalidRequestError' });
    await admin.as(http().post(`/api/v1/admin/affiliates/${id}/payouts`)).expect(409);
    stripe.transferError = null;
    expect(await adminRow(id)).toMatchObject({ payoutInProgress: false, availableCents: 6000 });

    const { rows } = await pool.query(`SELECT action FROM platform.audit_log WHERE target_id = $1 OR metadata->>'affiliateId' = $1 ORDER BY created_at`, [id]);
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(['billing.affiliate_updated', 'billing.affiliate_payout']));
  });

  it('paiement fermé : les versements le sont aussi', async () => {
    const closed = Object.create(stripe) as OfflineStripe;
    Object.defineProperty(closed, 'enabled', { value: false });
    const { app: shut, tokenFor: tf } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(closed));
    try {
      const token = await tf();
      const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
      users.push((await as(request(shut.getHttpServer()).get('/api/v1/me')).expect(200)).body.id);
      await as(request(shut.getHttpServer()).post('/api/v1/me/affiliate').send({ acceptTerms: true })).expect(200);
      await as(request(shut.getHttpServer()).post('/api/v1/me/affiliate/connect')).expect(503);
      expect((await request(shut.getHttpServer()).get('/api/v1/affiliate-program').expect(200)).body.paymentEnabled).toBe(false);
    } finally {
      await shut.close();
    }
  });

  it('RGPD : export, puis effacement qui ferme le programme et annule le non-versé', async () => {
    const a = await affiliate();
    const id = await affiliateId(a.id);
    const f = await referred(a.code);
    await invoicePaid(f.customer).res.expect(200);

    const mine = (await a.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(mine.affiliation).toEqual([expect.objectContaining({ referral_code: a.code, status: 'active' })]);
    expect(mine.commissionsAffiliation).toHaveLength(1);
    const theirs = (await f.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data;
    expect(theirs.invitationRecue).toEqual([expect.objectContaining({ referral_code: a.code })]);

    await a.as(http().post('/api/v1/me/privacy/erasure').send({ confirmation: 'SUPPRIMER' })).expect(200);
    await pool.query(`UPDATE iam.users SET deletion_due_at = now() - interval '1 second' WHERE id = $1`, [a.id]);
    await app.get(PrivacyService).eraseDue(new Date());
    expect((await pool.query(`SELECT status FROM billing.affiliates WHERE id = $1`, [id])).rows[0]).toEqual({ status: 'closed' });
    expect((await pool.query(`SELECT status, void_reason FROM billing.affiliate_commissions WHERE affiliate_id = $1`, [id])).rows)
      .toEqual([{ status: 'void', void_reason: 'compte supprimé' }]);
    // Le filleul ne rapporte plus rien.
    await invoicePaid(f.customer, { reason: 'subscription_cycle' }).res.expect(200);
    expect((await pool.query(`SELECT count(*)::int AS n FROM billing.affiliate_commissions WHERE affiliate_id = $1`, [id])).rows[0].n).toBe(1);
  });
});
