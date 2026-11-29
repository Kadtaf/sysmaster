import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import type { PushMessage, PushTicket } from '../src/modules/notification/domain/push';
import { PushGateway } from '../src/modules/notification/infrastructure/push-gateway';
import { PushSender } from '../src/modules/notification/infrastructure/push-sender';
import { OutboxRelay } from '../src/shared/events/outbox-relay';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('Notifications push (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  let relay: OutboxRelay;
  let sender: PushSender;
  const users: string[] = [];
  const sent: PushMessage[] = [];
  /** Ticket renvoyé pour chaque jeton ; une erreur lancée simule un service injoignable. */
  let reply: (m: PushMessage) => PushTicket = () => ({ status: 'ok', id: 'ticket' });
  let down = false;
  /** Service Expo simulé : rien ne part sur le réseau. */
  class FakeGateway extends PushGateway {
    constructor() { super({ enabled: true }); }
    override async send(messages: PushMessage[]) {
      if (down) throw new Error('Service injoignable (simulé)');
      sent.push(...messages);
      return messages.map(reply);
    }
  }
  const http = () => request(app.getHttpServer());
  const deviceToken = () => `ExponentPushToken[${Math.random().toString(36).slice(2, 14)}xyz]`;

  async function member(roles = ['learner']) {
    const identity = newIdentity();
    const token = await tokenFor(identity, roles);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    await as(http().get('/api/v1/me')).expect(200);
    const id = (await pool.query(`SELECT id FROM iam.users WHERE idp_subject = $1`, [identity.sub])).rows[0].id as string;
    users.push(id);
    return { id, as };
  }
  const pushes = async (userId: string) =>
    (await pool.query(`SELECT type, sent_at IS NOT NULL AS sent, attempts FROM notification.notifications
                        WHERE user_id = $1 AND channel = 'push' ORDER BY created_at`, [userId])).rows;
  const devices = async (userId: string) =>
    (await pool.query(`SELECT token FROM notification.push_devices WHERE user_id = $1`, [userId])).rows.map((r) => r.token as string);
  /** Une demande de mentorat : le mentor est prévenu. */
  async function mentorship() {
    const mentor = await member(['mentor']);
    const learner = await member();
    await mentor.as(http().put('/api/v1/community/mentors/me').send({ bio: 'Je réponds volontiers aux questions sur Linux.', topics: ['linux'], maxMentees: 3 })).expect(200);
    const ask = async () => {
      await learner.as(http().post('/api/v1/community/mentorships')
        .send({ mentorUserId: mentor.id, topic: 'Réviser systemd en privé', message: 'Je cherche une méthode pour réviser systemd.' })).expect(201);
      const deadline = Date.now() + 5000;
      while ((await pool.query(`SELECT 1 FROM notification.notifications WHERE user_id = $1 AND channel = 'in_app'`, [mentor.id])).rowCount === 0 && Date.now() < deadline) {
        await relay.drain();
        await new Promise((r) => setTimeout(r, 50));
      }
    };
    return { mentor, learner, ask };
  }

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(PushGateway).useValue(new FakeGateway())));
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    relay = app.get(OutboxRelay);
    sender = app.get(PushSender);
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM community.mentorships WHERE mentor_id = ANY($1::uuid[]) OR mentee_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM community.mentor_profiles WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM notification.push_devices WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool?.end();
    await app?.close();
  });
  afterEach(() => {
    down = false;
    reply = () => ({ status: 'ok', id: 'ticket' });
  });

  it('sans téléphone enregistré, rien n’est préparé ; un jeton invalide est refusé', async () => {
    const { mentor, ask } = await mentorship();
    await mentor.as(http().put('/api/v1/me/push-devices').send({ token: 'pas-un-jeton', platform: 'android' })).expect(400);
    await mentor.as(http().put('/api/v1/me/push-devices').send({ token: deviceToken(), platform: 'windows' })).expect(400);
    await ask();
    expect(await pushes(mentor.id)).toEqual([]);
    expect((await mentor.as(http().get('/api/v1/me/push-devices')).expect(200)).body).toEqual({ pushEnabled: true, devices: 0 });
  });

  it('téléphone enregistré : notification envoyée avec son titre seulement, sans le sujet privé', async () => {
    const { mentor, ask } = await mentorship();
    const token = deviceToken();
    await mentor.as(http().put('/api/v1/me/push-devices').send({ token, platform: 'ios' })).expect(204);
    await mentor.as(http().put('/api/v1/me/push-devices').send({ token, platform: 'ios' })).expect(204); // rafraîchi, pas doublé
    expect((await mentor.as(http().get('/api/v1/me/push-devices')).expect(200)).body.devices).toBe(1);
    await ask();
    expect(await pushes(mentor.id)).toEqual([{ type: 'mentorship', sent: false, attempts: 0 }]);

    await sender.run();
    const msg = sent.find((m) => m.to === token)!;
    expect(msg.title).toBe('Nouvelle demande de mentorat');
    expect(JSON.stringify(msg)).not.toContain('systemd');
    expect(msg.data.href).toMatch(/^\/communaute\/mentorat\//);
    expect(await pushes(mentor.id)).toEqual([{ type: 'mentorship', sent: true, attempts: 1 }]);
    expect((await mentor.as(http().get('/api/v1/me/notifications')).expect(200)).body.pushEnabled).toBe(true);
  });

  it('type coupé : rien ; service en panne : nouvel essai ; application désinstallée : jeton oublié', async () => {
    const { mentor, ask } = await mentorship();
    const token = deviceToken();
    await mentor.as(http().put('/api/v1/me/push-devices').send({ token, platform: 'android' })).expect(204);

    await mentor.as(http().put('/api/v1/me/notifications/preferences').send({ preferences: [{ type: 'mentorship', channel: 'push', enabled: false }] })).expect(200);
    await ask();
    expect(await pushes(mentor.id)).toEqual([]);
    await mentor.as(http().put('/api/v1/me/notifications/preferences').send({ preferences: [{ type: 'mentorship', channel: 'push', enabled: true }] })).expect(200);

    const second = await mentorship();
    await second.mentor.as(http().put('/api/v1/me/push-devices').send({ token, platform: 'android' })).expect(204); // même téléphone, autre compte
    expect(await devices(mentor.id)).toEqual([]);
    expect(await devices(second.mentor.id)).toEqual([token]);
    await mentor.as(http().delete('/api/v1/me/push-devices').send({ token })).expect(204); // pas le sien : sans effet
    expect(await devices(second.mentor.id)).toEqual([token]);

    await second.ask();
    down = true;
    await sender.run();
    expect(await pushes(second.mentor.id)).toEqual([{ type: 'mentorship', sent: false, attempts: 1 }]);

    down = false;
    reply = () => ({ status: 'error', message: 'not registered', details: { error: 'DeviceNotRegistered' } });
    await pool.query(`UPDATE notification.notifications SET next_attempt_at = now() - interval '1 minute' WHERE user_id = $1 AND channel = 'push'`, [second.mentor.id]);
    await sender.run();
    expect(await devices(second.mentor.id)).toEqual([]);
    expect(await pushes(second.mentor.id)).toEqual([]);
  });

  it('déconnexion : le téléphone est retiré', async () => {
    const someone = await member();
    const token = deviceToken();
    await someone.as(http().put('/api/v1/me/push-devices').send({ token, platform: 'ios' })).expect(204);
    await someone.as(http().delete('/api/v1/me/push-devices').send({ token })).expect(204);
    expect(await devices(someone.id)).toEqual([]);
  });
});
