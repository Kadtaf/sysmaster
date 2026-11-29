import { pushMessages, readTickets } from './push';

describe('Notifications push', () => {
  it('le message ne porte que le titre et le lien interne', () => {
    expect(pushMessages(['ExponentPushToken[abc]'], { title: 'Votre réponse a été acceptée', href: '/communaute/1' })).toEqual([
      { to: 'ExponentPushToken[abc]', title: 'Votre réponse a été acceptée', data: { href: '/communaute/1' }, sound: 'default', priority: 'high' },
    ]);
  });

  it('lit les tickets : livré, à réessayer, jetons à oublier', () => {
    const stale = { status: 'error' as const, details: { error: 'DeviceNotRegistered' } };
    const rate = { status: 'error' as const, details: { error: 'MessageRateExceeded' } };
    expect(readTickets(['a', 'b'], [{ status: 'ok' }, stale])).toEqual({ delivered: true, retry: false, staleTokens: ['b'] });
    expect(readTickets(['a'], [rate])).toEqual({ delivered: false, retry: true, staleTokens: [] });
    expect(readTickets(['a'], [stale])).toEqual({ delivered: false, retry: false, staleTokens: ['a'] });
    expect(readTickets(['a'], [{ status: 'error', details: { error: 'MessageTooBig' } }])).toEqual({ delivered: false, retry: false, staleTokens: [] });
    expect(readTickets(['a'], [])).toEqual({ delivered: false, retry: true, staleTokens: [] });
  });
});
