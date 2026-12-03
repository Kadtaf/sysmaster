import {
  affiliateSettings, availableAt, claimBlocker, commissionCents, newReferralCode, normalizeReferralCode, payoutBlocker, withinCommissionPeriod,
} from './affiliation';

const now = new Date('2026-12-03T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const claimer = (o: Partial<{ createdAt: Date; alreadyReferred: boolean; everSubscribed: boolean }> = {}) => ({
  id: 'u-filleul', createdAt: daysAgo(2), alreadyReferred: false, everSubscribed: false, ...o,
});
const affiliate = { userId: 'u-affilie', status: 'active' };

describe('affiliation', () => {
  it('réglages : valeurs par défaut, et valeurs hors bornes ignorées', () => {
    expect(affiliateSettings({})).toEqual({ commissionPct: 20, months: 12, holdDays: 30, minPayoutCents: 5000, claimWindowDays: 30 });
    expect(affiliateSettings({ AFFILIATE_COMMISSION_PCT: '30', AFFILIATE_MONTHS: '6', AFFILIATE_HOLD_DAYS: '0' }))
      .toMatchObject({ commissionPct: 30, months: 6, holdDays: 0 });
    expect(affiliateSettings({ AFFILIATE_COMMISSION_PCT: '80', AFFILIATE_MONTHS: 'x', AFFILIATE_HOLD_DAYS: '-1', AFFILIATE_MIN_PAYOUT_CENTS: ' ' }))
      .toMatchObject({ commissionPct: 20, months: 12, holdDays: 30, minPayoutCents: 5000 });
  });

  it('codes : sans caractère ambigu, normalisés, refusés s’ils sont mal formés', () => {
    for (let i = 0; i < 50; i++) expect(newReferralCode()).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(normalizeReferralCode('  abc234xy ')).toBe('ABC234XY');
    expect(normalizeReferralCode('ab-12')).toBeNull();
    expect(normalizeReferralCode('A'.repeat(17))).toBeNull();
  });

  it('invitation : nouveau compte jamais abonné, ni soi-même ni deux fois', () => {
    const base = { affiliate, now, windowDays: 30 };
    expect(claimBlocker({ ...base, claimer: claimer() })).toBeNull();
    expect(claimBlocker({ ...base, affiliate: null, claimer: claimer() })).toMatch(/plus valable/);
    expect(claimBlocker({ ...base, affiliate: { ...affiliate, status: 'suspended' }, claimer: claimer() })).toMatch(/plus valable/);
    expect(claimBlocker({ ...base, claimer: { ...claimer(), id: 'u-affilie' } })).toMatch(/propre invitation/);
    expect(claimBlocker({ ...base, claimer: claimer({ alreadyReferred: true }) })).toMatch(/déjà accepté/);
    expect(claimBlocker({ ...base, claimer: claimer({ everSubscribed: true }) })).toMatch(/jamais abonnées/);
    expect(claimBlocker({ ...base, claimer: claimer({ createdAt: daysAgo(30) }) })).toBeNull();
    expect(claimBlocker({ ...base, claimer: claimer({ createdAt: daysAgo(31) }) })).toMatch(/30 jours/);
  });

  it('commission : arrondie au centime inférieur, nulle sans base', () => {
    expect(commissionCents(1999, 20)).toBe(399);
    expect(commissionCents(999, 33.33)).toBe(332);
    expect(commissionCents(0, 20)).toBe(0);
    expect(commissionCents(1000, 0)).toBe(0);
  });

  it('période : les mois suivant le premier paiement, puis plus rien', () => {
    const first = new Date('2026-01-31T10:00:00Z');
    expect(withinCommissionPeriod(null, now, 12)).toBe(true);
    expect(withinCommissionPeriod(first, new Date('2026-12-31T00:00:00Z'), 12)).toBe(true);
    expect(withinCommissionPeriod(first, new Date('2027-02-01T00:00:00Z'), 12)).toBe(false);
    expect(availableAt(now, 30).toISOString()).toBe('2027-01-02T12:00:00.000Z');
  });

  it('versement : paiement ouvert, compte actif et complété, minimum atteint, un seul à la fois', () => {
    const ok = { enabled: true, status: 'active', connected: true, payoutsEnabled: true, availableCents: 5000, minPayoutCents: 5000, payoutInProgress: false };
    expect(payoutBlocker(ok)).toBeNull();
    expect(payoutBlocker({ ...ok, enabled: false })).toMatch(/pas encore ouvert/);
    expect(payoutBlocker({ ...ok, status: 'suspended' })).toMatch(/suspendu/);
    expect(payoutBlocker({ ...ok, status: 'closed' })).toMatch(/fermé/);
    expect(payoutBlocker({ ...ok, payoutsEnabled: false })).toMatch(/coordonnées/);
    expect(payoutBlocker({ ...ok, payoutInProgress: true })).toMatch(/déjà en cours/);
    expect(payoutBlocker({ ...ok, availableCents: 4999 })).toBe('Le solde versable n’atteint pas le minimum (50,00 €).');
  });
});
