import { aiDiagnosticBlocker, labBlocker, monthStart, parseTrialDays, planLimits, trialDaysFor, examPaymentRequired, examPrice, aiDailyCap, aiQuestionsPerDay, checkoutBlocker, effectivePlan, isStale, parsePriceMap, UNLIMITED_FAIR_USE } from './billing';

const sub = (plan: string, status: Parameters<typeof effectivePlan>[0][number]['status']) => ({ plan, status, currentPeriodEnd: null });

describe('facturation', () => {
  it('offre effective : abonnement en règle, sinon gratuite', () => {
    // Siège d'organisation : la meilleure des deux offres.
    expect(effectivePlan([], 'pro')).toBe('pro');
    expect(effectivePlan([sub('premium', 'active')], 'pro')).toBe('pro');
    expect(effectivePlan([sub('pro', 'active')], 'premium')).toBe('pro');
    expect(effectivePlan([sub('premium', 'canceled')], null)).toBe('free');
    expect(effectivePlan([])).toBe('free');
    expect(effectivePlan([sub('pro', 'active')])).toBe('pro');
    expect(effectivePlan([sub('premium', 'trialing')])).toBe('premium');
    // Carte refusée : l'accès reste pendant les relances.
    expect(effectivePlan([sub('premium', 'past_due')])).toBe('premium');
    expect(effectivePlan([sub('pro', 'canceled'), sub('premium', 'unpaid')])).toBe('free');
    expect(effectivePlan([sub('pro', 'incomplete')])).toBe('free');
  });

  it('quota IA de l’offre, illimité borné par l’usage raisonnable', () => {
    expect(aiQuestionsPerDay({ 'ai.questions_per_day': 10 })).toBe(10);
    expect(aiQuestionsPerDay({ 'ai.questions_per_day': 'unlimited' })).toBeNull();
    expect(aiQuestionsPerDay({})).toBe(0);
    expect(aiDailyCap({ 'ai.questions_per_day': 'unlimited' })).toBe(UNLIMITED_FAIR_USE);
  });

  it('paiement refusé : fermé, prix manquant, abonnement déjà ouvert', () => {
    expect(checkoutBlocker({ enabled: false, priceId: 'price_1', open: [] })).toMatch(/pas encore ouvert/);
    expect(checkoutBlocker({ enabled: true, priceId: null, open: [] })).toMatch(/en ligne/);
    expect(checkoutBlocker({ enabled: true, priceId: 'price_1', open: [sub('premium', 'past_due')] })).toMatch(/déjà un abonnement/);
    expect(checkoutBlocker({ enabled: true, priceId: 'price_1', open: [sub('premium', 'canceled')] })).toBeNull();
  });

  it('STRIPE_PRICES : paires offre:prix, entrées douteuses ignorées', () => {
    const m = parsePriceMap(' premium:price_ABC , pro:price_123,bad,entreprise:prod_x,');
    expect([...m]).toEqual([['premium', 'price_ABC'], ['pro', 'price_123']]);
    expect(parsePriceMap(undefined).size).toBe(0);
  });

  it('un événement plus ancien que la ligne est ignoré', () => {
    expect(isStale(null, new Date(1))).toBe(false);
    expect(isStale(new Date(2000), new Date(1000))).toBe(true);
    expect(isStale(new Date(1000), new Date(1000))).toBe(false);
  });

  it('prix d’examen : remise de l’offre, arrondie au centime ; payant seulement si le paiement est ouvert', () => {
    expect(examPrice(7900, 0)).toBe(7900);
    expect(examPrice(7900, 20)).toBe(6320);
    expect(examPrice(4900, 40)).toBe(2940);
    expect(examPrice(999, 33)).toBe(669);
    expect(examPrice(7900, 150)).toBe(0);
    expect(examPaymentRequired(false, 7900)).toBe(false);
    expect(examPaymentRequired(true, 0)).toBe(false);
    expect(examPaymentRequired(true, 6320)).toBe(true);
  });

  it('plafonds d’une offre : clé absente ou « unlimited » = sans plafond', () => {
    expect(planLimits({ 'labs.categories': ['linux'], 'labs.hours_per_month': 2, 'ai.diagnostics_per_month': 3 }))
      .toEqual({ labCategories: ['linux'], labHoursPerMonth: 2, aiDiagnosticsPerMonth: 3 });
    expect(planLimits({ 'labs.categories': 'all', 'ai.diagnostics_per_month': 'unlimited' }))
      .toEqual({ labCategories: null, labHoursPerMonth: null, aiDiagnosticsPerMonth: null });
    expect(planLimits({})).toEqual({ labCategories: null, labHoursPerMonth: null, aiDiagnosticsPerMonth: null });
  });

  it('labs : catégorie hors offre, puis heures du mois épuisées', () => {
    const free = planLimits({ 'labs.categories': ['linux'], 'labs.hours_per_month': 2 });
    expect(labBlocker(free, { category: 'docker', usedMinutes: 0 })).toMatch(/docker/);
    expect(labBlocker(free, { category: 'linux', usedMinutes: 119 })).toBeNull();
    expect(labBlocker(free, { category: 'linux', usedMinutes: 120 })).toMatch(/2 h/);
    expect(labBlocker(planLimits({}), { category: 'cyber', usedMinutes: 10_000 })).toBeNull();
  });

  it('diagnostics par l’IA : refus au plafond du mois', () => {
    const free = planLimits({ 'ai.diagnostics_per_month': 3 });
    expect(aiDiagnosticBlocker(free, 2)).toBeNull();
    expect(aiDiagnosticBlocker(free, 3)).toMatch(/3 diagnostics/);
    expect(aiDiagnosticBlocker(planLimits({}), 999)).toBeNull();
  });

  it('mois civil en UTC', () => {
    expect(monthStart(new Date('2026-12-31T23:30:00Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('essai gratuit : 7 jours par défaut, borné, premier abonnement seulement', () => {
    expect(parseTrialDays(undefined)).toBe(7);
    expect(parseTrialDays('')).toBe(7);
    expect(parseTrialDays('0')).toBe(0);
    expect(parseTrialDays('14')).toBe(14);
    expect(parseTrialDays('90')).toBe(30);
    expect(parseTrialDays('-1')).toBe(7);
    expect(parseTrialDays('abc')).toBe(7);
    expect(trialDaysFor(7, [])).toBe(7);
    expect(trialDaysFor(7, [sub('premium', 'incomplete_expired')])).toBe(7);
    expect(trialDaysFor(7, [sub('premium', 'canceled')])).toBe(0);
  });
});
