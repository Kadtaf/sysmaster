import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { BillingService } from '../src/modules/billing/application/billing.service';
import { PaymentGateway } from '../src/modules/billing/application/ports';
import { createTestApp } from './helpers/test-app';
import { OfflineStripe, signedWebhook, stripeEvent, subscriptionObject, WHSEC } from './helpers/offline-stripe';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const evt = stripeEvent;
const subscription = subscriptionObject;

describeDb('Paiement (e2e)', () => {
  describe('sans clé Stripe', () => {
    let app: INestApplication;
    let tokenFor: (typeof createTestApp extends (...a: never[]) => Promise<infer R> ? R : never)['tokenFor'];
    beforeAll(async () => {
      delete process.env.STRIPE_SECRET_KEY;
      ({ app, tokenFor } = await createTestApp());
    });
    afterAll(() => app?.close());

    it('les offres s’affichent mais rien ne se paie, et le webhook est fermé', async () => {
      const http = () => request(app.getHttpServer());
      const plans = await http().get('/api/v1/billing/plans').expect(200);
      expect(plans.body.enabled).toBe(false);
      expect(plans.body.plans.map((p: { code: string }) => p.code)).toEqual(expect.arrayContaining(['free', 'premium', 'pro']));
      expect(plans.body.plans.every((p: { purchasable: boolean }) => !p.purchasable)).toBe(true);
      const free = plans.body.plans.find((p: { code: string }) => p.code === 'free');
      expect(free).toMatchObject({ priceCents: 0, aiQuestionsPerDay: 10 });

      const token = await tokenFor();
      await http().post('/api/v1/me/billing/checkout').auth(token, { type: 'bearer' }).send({ plan: 'premium' }).expect(503);
      const me = await http().get('/api/v1/me/billing').auth(token, { type: 'bearer' }).expect(200);
      expect(me.body).toMatchObject({ enabled: false, plan: 'free', subscription: null, canManage: false, invoices: [] });
      await http().post('/api/v1/billing/webhook').set('stripe-signature', 'x').send({}).expect(503);
    });
  });

  describe('avec Stripe (appels sortants simulés)', () => {
    let app: INestApplication;
    let pool: Pool;
    let tokenFor: (typeof createTestApp extends (...a: never[]) => Promise<infer R> ? R : never)['tokenFor'];
    const stripe = new OfflineStripe();
    const http = () => request(app.getHttpServer());
    const webhook = (event: object, secret = WHSEC) => {
      const { payload, signature } = signedWebhook(event, secret);
      return http().post('/api/v1/billing/webhook').set('content-type', 'application/json').set('stripe-signature', signature).send(payload);
    };

    beforeAll(async () => {
      pool = new Pool({ connectionString: process.env.DATABASE_URL });
      ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(PaymentGateway).useValue(stripe)));
    });
    afterAll(async () => {
      await app?.close();
      await pool?.end();
    });

    it('souscription : paiement, webhook signé, offre appliquée au quota IA, résiliation', async () => {
      const token = await tokenFor();
      const auth = (r: request.Test) => r.auth(token, { type: 'bearer' });
      const me = await auth(http().get('/api/v1/me')).expect(200);
      const userId: string = me.body.id;

      const plans = await http().get('/api/v1/billing/plans').expect(200);
      expect(plans.body.enabled).toBe(true);
      expect(plans.body.plans.find((p: { code: string }) => p.code === 'pro').purchasable).toBe(true);
      expect(plans.body.plans.find((p: { code: string }) => p.code === 'enterprise').purchasable).toBe(false);

      // Offre inconnue ou sur devis : refusée avant tout appel à Stripe.
      await auth(http().post('/api/v1/me/billing/checkout')).send({ plan: 'enterprise' }).expect(400);

      const checkout = await auth(http().post('/api/v1/me/billing/checkout')).send({ plan: 'premium' }).expect(200);
      expect(checkout.body.url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
      const sent = stripe.calls.find((c) => c.method === 'createCheckout')!.args as Record<string, string>;
      expect(sent).toMatchObject({ priceId: 'price_premium', userId });
      expect(sent.successUrl).toMatch(/\/abonnement\?paiement=ok$/);
      // Aucune donnée personnelle envoyée à la création du client : seulement l'identifiant interne.
      expect(stripe.calls.find((c) => c.method === 'createCustomer')!.args).toBe(userId);
      const customer = (await pool.query(`SELECT stripe_customer_id FROM billing.customers WHERE user_id = $1`, [userId])).rows[0].stripe_customer_id;

      // Un second paiement réutilise le même client.
      await auth(http().post('/api/v1/me/billing/checkout')).send({ plan: 'pro' }).expect(200);
      expect(stripe.calls.filter((c) => c.method === 'createCustomer')).toHaveLength(1);

      // Avant le webhook, rien n'a changé.
      expect((await auth(http().get('/api/v1/me/billing')).expect(200)).body.plan).toBe('free');
      const billing = app.get(BillingService);
      expect(await billing.aiDailyCap(userId)).toBe(10);

      // Signature fausse : refusée, rien d'écrit.
      const subId = `sub_e2e_${Date.now()}`;
      const created = evt('customer.subscription.created', subscription({ id: subId, customer, userId }));
      await webhook(created, 'whsec_pirate').expect(400);
      expect((await auth(http().get('/api/v1/me/billing')).expect(200)).body.plan).toBe('free');

      await webhook(created).expect(200, { received: true, duplicate: false });
      // Stripe renvoie parfois le même événement : sans effet la seconde fois.
      await webhook(created).expect(200, { received: true, duplicate: true });

      const status = (await auth(http().get('/api/v1/me/billing')).expect(200)).body;
      expect(status).toMatchObject({ plan: 'premium', canManage: true, subscription: { plan: 'premium', status: 'active', cancelAtPeriodEnd: false } });
      expect(await billing.aiDailyCap(userId)).toBe(100);

      // Déjà abonné : on ne paie pas deux fois, on passe par le portail.
      await auth(http().post('/api/v1/me/billing/checkout')).send({ plan: 'pro' }).expect(409);
      const portal = await auth(http().post('/api/v1/me/billing/portal')).expect(200);
      expect(portal.body.url).toMatch(/^https:\/\/billing\.stripe\.test\//);

      // Passage à Pro par le portail, puis un vieil événement arrivé en retard : ignoré.
      const now = Math.floor(Date.now() / 1000);
      await webhook(evt('customer.subscription.updated', subscription({ id: subId, customer, price: 'price_pro' }), now + 10)).expect(200);
      await webhook(evt('customer.subscription.updated', subscription({ id: subId, customer, price: 'price_premium' }), now - 100)).expect(200);
      expect((await auth(http().get('/api/v1/me/billing')).expect(200)).body.plan).toBe('pro');
      expect(await billing.aiDailyCap(userId)).toBe(500);

      // Facture payée, visible dans Mon abonnement.
      await webhook(evt('invoice.paid', {
        id: `in_e2e_${Date.now()}`, object: 'invoice', customer, status: 'paid', amount_paid: 1999, amount_due: 1999, currency: 'eur',
        hosted_invoice_url: 'https://invoice.stripe.test/i/1', invoice_pdf: null, created: now,
      }, now + 11)).expect(200);
      const invoices = (await auth(http().get('/api/v1/me/billing')).expect(200)).body.invoices;
      expect(invoices).toEqual([expect.objectContaining({ amountCents: 1999, currency: 'EUR', status: 'paid', url: 'https://invoice.stripe.test/i/1' })]);

      // Résiliation effective : retour à l'offre gratuite.
      await webhook(evt('customer.subscription.deleted', subscription({ id: subId, customer, price: 'price_pro', status: 'canceled' }), now + 20)).expect(200);
      expect((await auth(http().get('/api/v1/me/billing')).expect(200)).body).toMatchObject({ plan: 'free', subscription: { status: 'canceled' } });
      expect(await billing.aiDailyCap(userId)).toBe(10);
    });

    it('plafonds de l’offre gratuite (labs, diagnostics par l’IA) et essai gratuit du premier abonnement', async () => {
      const token = await tokenFor();
      const auth = (r: request.Test) => r.auth(token, { type: 'bearer' });
      const userId: string = (await auth(http().get('/api/v1/me')).expect(200)).body.id;

      expect((await http().get('/api/v1/billing/plans').expect(200)).body.trialDays).toBe(7);
      let st = (await auth(http().get('/api/v1/me/billing')).expect(200)).body;
      expect(st.trialDays).toBe(7);
      expect(st.usage).toMatchObject({ aiDiagnostics: { used: 0, limit: 3 }, labHours: { used: 0, limit: 2 }, labCategories: ['linux'] });

      // Catégorie hors de l'offre : 402 ; un lab Linux démarre.
      const docker = await auth(http().post('/api/v1/labs/docker-port-deja-alloue/instances')).expect(402);
      expect(docker.body.message).toMatch(/docker/);
      await auth(http().post('/api/v1/labs/linux-port-80-occupe/instances')).expect(200);

      // Deux heures déjà passées en labs ce mois-ci : une nouvelle session est refusée, la reprise reste possible.
      await pool.query(
        `INSERT INTO labs.instances (template_id, user_id, status, started_at, expires_at, ended_at)
         SELECT id, $1, 'expired', now() - interval '3 hours', now() - interval '1 hour', now() - interval '1 hour' FROM labs.lab_templates WHERE slug = 'linux-disque-plein-nginx'`,
        [userId],
      );
      await auth(http().post('/api/v1/labs/linux-disque-plein-nginx/instances')).expect(402);
      await auth(http().post('/api/v1/labs/linux-port-80-occupe/instances')).expect(200);
      await auth(http().post('/api/v1/labs/linux-port-80-occupe/instances?fresh=true')).expect(402);

      // Trois lectures par l'IA ce mois-ci : la suivante passe aux mots-clés, la capture est refusée (402).
      await pool.query(
        `INSERT INTO ai.agent_runs (user_id, agent_code, model, outcome) SELECT $1, 'symptom_extractor', 'test', 'ok' FROM generate_series(1, 3)`,
        [userId],
      );
      const analyzed = await auth(http().post('/api/v1/diagnostic/analyze'))
        .send({ platform: 'windows', description: 'Mon PC redémarre seul en jeu et chauffe', useAi: true }).expect(201);
      expect(analyzed.body.extraction).toMatchObject({ method: 'rules', note: expect.stringMatching(/3 diagnostics par l’IA/) });
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      await auth(http().post('/api/v1/diagnostic/screenshot')).field('platform', 'windows').attach('image', png, 'capture.png').expect(402);
      st = (await auth(http().get('/api/v1/me/billing')).expect(200)).body;
      expect(st.usage.aiDiagnostics.used).toBe(3);
      expect(st.usage.labHours.used).toBeGreaterThanOrEqual(2);

      // Premier abonnement : essai transmis à Stripe. Après un abonnement, plus d'essai.
      stripe.calls.length = 0;
      await auth(http().post('/api/v1/me/billing/checkout')).send({ plan: 'premium' }).expect(200);
      expect(stripe.calls.find((c) => c.method === 'createCheckout')!.args).toMatchObject({ trialDays: 7 });
      const customer = (await pool.query(`SELECT stripe_customer_id FROM billing.customers WHERE user_id = $1`, [userId])).rows[0].stripe_customer_id;
      await webhook(evt('customer.subscription.deleted', subscription({ id: `sub_e2e_t_${Date.now()}`, customer, status: 'canceled' }))).expect(200);
      expect((await auth(http().get('/api/v1/me/billing')).expect(200)).body.trialDays).toBe(0);
      stripe.calls.length = 0;
      await auth(http().post('/api/v1/me/billing/checkout')).send({ plan: 'premium' }).expect(200);
      expect(stripe.calls.find((c) => c.method === 'createCheckout')!.args).toMatchObject({ trialDays: 0 });
    });

    it('plafonds réglables par un administrateur, journalisés', async () => {
      const learner = await tokenFor();
      const admin = await tokenFor(undefined, ['admin']);
      const limits = { 'ai.questions_per_day': 120, 'ai.diagnostics_per_month': 'unlimited', 'labs.hours_per_month': 25, 'labs.categories': ['linux', 'docker'] };
      const patch = (token: string, code: string, body: object) => http().patch(`/api/v1/admin/billing/plans/${code}/limits`).auth(token, { type: 'bearer' }).send(body);
      const before = (await pool.query(`SELECT features FROM billing.plans WHERE code = 'premium'`)).rows[0].features;
      try {
        await patch(learner, 'premium', limits).expect(403);
        await patch(admin, 'enterprise', limits).expect(404);
        await patch(admin, 'premium', { ...limits, 'labs.categories': ['jeux'] }).expect(400);
        await patch(admin, 'premium', limits).expect(204);
        const premium = (await http().get('/api/v1/billing/plans').expect(200)).body.plans.find((p: { code: string }) => p.code === 'premium');
        expect(premium.features).toMatchObject({ ...limits, 'certifications.discount_pct': 20 });
        expect(premium.aiQuestionsPerDay).toBe(120);
        const log = await pool.query(`SELECT metadata FROM platform.audit_log WHERE action = 'billing.plan_limits' ORDER BY created_at DESC LIMIT 1`);
        expect(log.rows[0].metadata).toMatchObject({ before: { 'labs.hours_per_month': before['labs.hours_per_month'] }, after: limits });
      } finally {
        await pool.query(`UPDATE billing.plans SET features = $1 WHERE code = 'premium'`, [before]);
      }
    });

    it('abonnement d’un client pas encore lié : rattaché grâce aux métadonnées posées au paiement', async () => {
      const token = await tokenFor();
      const me = await request(app.getHttpServer()).get('/api/v1/me').auth(token, { type: 'bearer' }).expect(200);
      const customer = `cus_e2e_orphelin_${Date.now()}`;
      await webhook(evt('customer.subscription.created', subscription({ id: `sub_e2e_o_${Date.now()}`, customer, userId: me.body.id }))).expect(200);
      const st = await request(app.getHttpServer()).get('/api/v1/me/billing').auth(token, { type: 'bearer' }).expect(200);
      expect(st.body.plan).toBe('premium');
    });

    it('prix inconnu : aucune offre devinée, erreur pour que Stripe renvoie l’événement plus tard', async () => {
      const token = await tokenFor();
      const me = await request(app.getHttpServer()).get('/api/v1/me').auth(token, { type: 'bearer' }).expect(200);
      const e = evt('customer.subscription.created', subscription({ id: `sub_e2e_x_${Date.now()}`, customer: `cus_e2e_x_${Date.now()}`, userId: me.body.id, price: 'price_inconnu' }));
      await webhook(e).expect(500);
      const st = await request(app.getHttpServer()).get('/api/v1/me/billing').auth(token, { type: 'bearer' }).expect(200);
      expect(st.body.plan).toBe('free');
      // Rien n'est noté : le renvoi de Stripe sera traité normalement.
      const noted = await pool.query(`SELECT 1 FROM billing.stripe_webhook_events WHERE stripe_event_id = $1`, [e.id]);
      expect(noted.rowCount).toBe(0);
    });
  });
});
