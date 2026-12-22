import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { AiGateway, AiScreenshotRequest, AiScreenshotResponse, AiUnavailableError } from '../src/modules/assistant/application/ports';
import { sniffImage } from '../src/modules/diagnostic/application/read-screenshot.command';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

class FakeAi extends AiGateway {
  calls: AiScreenshotRequest[] = [];
  down = false;
  ask(): never {
    throw new Error('non utilisé ici');
  }
  extractSymptoms(): never {
    throw new Error('non utilisé ici');
  }
  async describeScreenshot(req: AiScreenshotRequest): Promise<AiScreenshotResponse> {
    this.calls.push(req);
    if (this.down) throw new AiUnavailableError('HTTP 503');
    return {
      visibleText: 'Erreur 1053 : le service n’a pas répondu à temps.\nContact : [e-mail masqué]',
      description: 'Boîte de dialogue d’erreur du gestionnaire de services Windows.',
      isScreenshot: true,
      masked: { email: 1 },
      model: 'fake',
      usage: { inputTokens: 1600, outputTokens: 80, cacheReadTokens: 0, cacheWriteTokens: 0 },
      latencyMs: 20,
      outcome: 'answered',
    };
  }
}

describe('reconnaissance du format réel', () => {
  it.each([
    [PNG, 'image/png'],
    [Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]), 'image/jpeg'],
    [Buffer.from('RIFF\0\0\0\0WEBPVP8 '), 'image/webp'],
    [Buffer.from('<svg onload="alert(1)">'), null],
    [Buffer.from('RIFF\0\0\0\0WAVEfmt '), null],
  ])('%#', (buf, expected) => expect(sniffImage(buf)).toBe(expected));
});

describeDb('Lecture d’une capture par l’IA (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const ai = new FakeAi();
  const http = () => request(app.getHttpServer());
  const previousQuota = process.env.ASSISTANT_DAILY_QUOTA;

  beforeAll(async () => {
    process.env.ASSISTANT_DAILY_QUOTA = '2';
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(AiGateway).useValue(ai)));
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  });
  afterAll(async () => {
    process.env.ASSISTANT_DAILY_QUOTA = previousQuota;
    await pool?.end();
    await app?.close();
  });
  beforeEach(() => {
    ai.calls = [];
    ai.down = false;
  });

  it('exige une connexion', async () => {
    await http().post('/api/v1/diagnostic/screenshot').attach('image', PNG, 'capture.png').expect(401);
    expect(ai.calls).toHaveLength(0);
  });

  it('capture lue, format vérifié sur le contenu, usage tracé ; l’image n’est pas conservée', async () => {
    const identity = newIdentity();
    const token = await tokenFor(identity);
    const res = await http()
      .post('/api/v1/diagnostic/screenshot')
      .auth(token, { type: 'bearer' })
      .field('platform', 'linux')
      // Type annoncé faux : c'est le contenu qui décide.
      .attach('image', PNG, { filename: 'capture.jpg', contentType: 'image/jpeg' })
      .expect(201);
    expect(res.body).toEqual({
      visibleText: expect.stringContaining('Erreur 1053'),
      description: expect.stringContaining('Windows'),
      isScreenshot: true,
      masked: { email: 1 },
      remainingToday: 1,
    });
    expect(ai.calls).toEqual([{ platform: 'linux', mediaType: 'image/png', imageBase64: PNG.toString('base64'), language: 'fr' }]);
    const { rows } = await pool.query(
      `SELECT r.agent_code, r.outcome, r.tokens_in FROM ai.agent_runs r JOIN iam.users u ON u.id = r.user_id WHERE u.idp_subject = $1`,
      [identity.sub],
    );
    expect(rows).toEqual([{ agent_code: 'screenshot_reader', outcome: 'ok', tokens_in: 1600 }]);
  });

  it('refuse ce qui n’est pas une image sans consommer le quota, et une image trop lourde', async () => {
    const identity = newIdentity();
    const token = await tokenFor(identity);
    const auth = (r: request.Test) => r.auth(token, { type: 'bearer' });
    const bad = await auth(http().post('/api/v1/diagnostic/screenshot'))
      .attach('image', Buffer.from('<svg onload="alert(1)"></svg>'), { filename: 'x.png', contentType: 'image/png' })
      .expect(400);
    expect(bad.body.message).toContain('Format non pris en charge');
    await auth(http().post('/api/v1/diagnostic/screenshot')).field('platform', 'windows').expect(400);
    await auth(http().post('/api/v1/diagnostic/screenshot'))
      .attach('image', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), 'grosse.png')
      .expect(413);
    expect(ai.calls).toHaveLength(0);
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM ai.agent_runs r JOIN iam.users u ON u.id = r.user_id WHERE u.idp_subject = $1`, [identity.sub]);
    expect(rows[0].n).toBe(0);
  });

  it('service en panne : 503 et essai compté ; puis quota atteint', async () => {
    const token = await tokenFor();
    const send = () => http().post('/api/v1/diagnostic/screenshot').auth(token, { type: 'bearer' }).attach('image', PNG, 'capture.png');
    ai.down = true;
    const down = await send().expect(503);
    expect(down.body.message).toContain('navigateur');
    ai.down = false;
    await send().expect(201);
    await send().expect(429);
  });
});
