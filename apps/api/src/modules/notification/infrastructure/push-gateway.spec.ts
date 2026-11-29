import { pushMessages } from '../domain/push';
import { PushGateway } from './push-gateway';

describe('PushGateway (service Expo)', () => {
  it('fermé par défaut ; ouvert, envoie au service Expo avec le jeton d’accès s’il est fourni', async () => {
    expect(PushGateway.fromEnv({}).enabled).toBe(false);
    expect(PushGateway.fromEnv({ PUSH_ENABLED: 'true' }).enabled).toBe(true);
    const calls: { url: string; init: RequestInit }[] = [];
    const http = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ data: [{ status: 'ok', id: 't1' }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const gw = new PushGateway({ enabled: true, accessToken: 'expo-secret', http });
    await expect(gw.send(pushMessages(['ExponentPushToken[abc]'], { title: 'T', href: null }))).resolves.toEqual([{ status: 'ok', id: 't1' }]);
    expect(calls[0]?.url).toBe('https://exp.host/--/api/v2/push/send');
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe('Bearer expo-secret');
    await expect(new PushGateway({ enabled: false }).send([])).rejects.toThrow();
    const failing = new PushGateway({ enabled: true, http: (async () => new Response('', { status: 502 })) as unknown as typeof fetch });
    await expect(failing.send([])).rejects.toThrow('HTTP 502');
  });
});
