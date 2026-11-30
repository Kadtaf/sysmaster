import { couponBlocker, discounted, normalizeCode, type Coupon } from './coupons';

const now = new Date('2026-11-30T12:00:00Z');
const coupon = (over: Partial<Coupon> = {}): Coupon => ({
  id: 'c', code: 'RENTREE20', percentOff: 20, appliesTo: ['subscription', 'exam'], subscriptionMonths: 3,
  expiresAt: null, maxRedemptions: null, active: true, redemptions: 0, ...over,
});
const ok = { now, alreadyUsed: false };

describe('codes promo', () => {
  it('normalise la saisie et refuse les formes impossibles', () => {
    expect(normalizeCode('  rentree20 ')).toBe('RENTREE20');
    expect(normalizeCode('ab')).toBeNull();
    expect(normalizeCode('code avec espace')).toBeNull();
    expect(normalizeCode('-DEBUT')).toBeNull();
  });

  it('accepte un code valable pour cet usage', () => {
    expect(couponBlocker(coupon(), 'exam', ok)).toBeNull();
  });

  it('refuse inconnu, inactif, expiré, hors usage, déjà utilisé, épuisé', () => {
    expect(couponBlocker(null, 'exam', ok)).toMatch(/n’existe pas/);
    expect(couponBlocker(coupon({ active: false }), 'exam', ok)).toMatch(/n’existe pas/);
    expect(couponBlocker(coupon({ expiresAt: now }), 'exam', ok)).toMatch(/expiré/);
    expect(couponBlocker(coupon({ appliesTo: ['subscription'] }), 'exam', ok)).toMatch(/examens/);
    expect(couponBlocker(coupon(), 'subscription', { now, alreadyUsed: true })).toMatch(/déjà utilisé/);
    expect(couponBlocker(coupon({ maxRedemptions: 2, redemptions: 2 }), 'exam', ok)).toMatch(/nombre d’utilisations/);
    expect(couponBlocker(coupon({ maxRedemptions: 2, redemptions: 1 }), 'exam', ok)).toBeNull();
  });

  it('calcule le montant remisé au centime', () => {
    expect(discounted(4900, 20)).toBe(3920);
    expect(discounted(3333, 15)).toBe(2833);
    expect(discounted(4900, 100)).toBe(0);
  });
});
