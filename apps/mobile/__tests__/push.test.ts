import { ApiClient } from '../src/lib/api';
import type { SecretStore } from '../src/lib/auth/session';
import { ContentCache, MemoryStore } from '../src/lib/cache';
import { PUSH_TOKEN_KEY, PushRegistration, type NotificationsPort } from '../src/lib/push';

const TOKEN = 'ExponentPushToken[abcdefghij12]';

function setup(over: Partial<NotificationsPort> = {}, server = { pushEnabled: true, devices: 0 }) {
  const secrets = new Map<string, string>();
  const store: SecretStore = {
    get: async (k) => secrets.get(k) ?? null,
    set: async (k, v) => { secrets.set(k, v); },
    delete: async (k) => { secrets.delete(k); },
  };
  const calls: { method: string; url: string; body: unknown }[] = [];
  const http = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ method: init.method ?? 'GET', url, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if ((init.method ?? 'GET') === 'GET') return new Response(JSON.stringify(server), { status: 200 });
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch;
  const api = new ApiClient({ baseUrl: 'https://api.test', cache: new ContentCache(new MemoryStore()), http, accessToken: async () => 'jeton' });
  const requestPermission = jest.fn(async () => 'granted' as const);
  const port: NotificationsPort = {
    projectId: 'projet-eas', platform: 'android', permission: async () => 'granted', requestPermission,
    expoPushToken: async () => TOKEN, ...over,
  };
  return { push: new PushRegistration(api, store, port), calls, secrets, requestPermission };
}

describe('Notifications push sur le téléphone', () => {
  it('ne demande la permission qu’au moment d’activer, puis enregistre le téléphone', async () => {
    const { push, calls, secrets, requestPermission } = setup();
    expect(await push.state('u1')).toBe('off');
    expect(requestPermission).not.toHaveBeenCalled();
    expect(await push.enable('u1')).toBe('on');
    expect(calls.at(-1)).toEqual({ method: 'PUT', url: 'https://api.test/me/push-devices', body: { token: TOKEN, platform: 'android' } });
    expect(JSON.parse(secrets.get(PUSH_TOKEN_KEY)!)).toEqual({ token: TOKEN, userId: 'u1' });
    expect(await push.state('u1')).toBe('on');
  });

  it('couper ou se déconnecter retire le téléphone du compte', async () => {
    const { push, calls, secrets } = setup();
    await push.enable('u1');
    expect(await push.disable()).toBe('off');
    expect(calls.at(-1)).toEqual({ method: 'DELETE', url: 'https://api.test/me/push-devices', body: { token: TOKEN } });
    expect(secrets.has(PUSH_TOKEN_KEY)).toBe(false);
  });

  it('un autre compte qui se connecte retire le téléphone de l’ancien (session expirée)', async () => {
    const { push, calls, secrets } = setup();
    await push.enable('ancien');
    calls.length = 0;
    await push.afterSignIn('nouveau');
    expect(calls.map((c) => c.method)).toEqual(['PUT', 'DELETE']);
    expect(secrets.has(PUSH_TOKEN_KEY)).toBe(false);
    expect(await push.state('nouveau')).toBe('off');
  });

  it('refus du téléphone, envoi fermé sur la plateforme, build sans projet Expo', async () => {
    expect(await setup({ requestPermission: async () => 'denied' }).push.enable('u1')).toBe('denied');
    expect(await setup({ permission: async () => 'denied' }).push.state('u1')).toBe('denied');
    expect(await setup({}, { pushEnabled: false, devices: 0 }).push.state('u1')).toBe('closed');
    const none = setup({ projectId: null });
    expect(await none.push.state('u1')).toBe('unavailable');
    expect(await none.push.enable('u1')).toBe('unavailable');
    expect(none.calls).toEqual([]);
  });
});
