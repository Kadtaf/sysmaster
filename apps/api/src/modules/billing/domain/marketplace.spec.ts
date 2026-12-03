import { labLocked, lessonLocked, listingBlocker, marketplaceSettings, purchaseBlocker, sellerCents, sellerPayoutBlocker } from './marketplace';

describe('marketplace', () => {
  it('réglages : valeurs par défaut, valeurs hors bornes ignorées', () => {
    expect(marketplaceSettings({})).toEqual({ sellerSharePct: 70, holdDays: 30, minPayoutCents: 2000 });
    expect(marketplaceSettings({ MARKETPLACE_SELLER_SHARE_PCT: '80', MARKETPLACE_HOLD_DAYS: '14' })).toMatchObject({ sellerSharePct: 80, holdDays: 14 });
    expect(marketplaceSettings({ MARKETPLACE_SELLER_SHARE_PCT: '120', MARKETPLACE_MIN_PAYOUT_CENTS: '10' })).toMatchObject({ sellerSharePct: 70, minPayoutCents: 2000 });
  });

  it('mise en vente : vendeur actif, son propre cours publié, prix de 1 à 500 €', () => {
    const ok = { seller: 'active' as const, ownsPublishedCourse: true, otherSeller: false, priceCents: 1500 };
    expect(listingBlocker(ok)).toBeNull();
    expect(listingBlocker({ ...ok, seller: null })).toMatch(/conditions de vente/);
    expect(listingBlocker({ ...ok, seller: 'suspended' })).toMatch(/pas actif/);
    expect(listingBlocker({ ...ok, ownsPublishedCourse: false })).toMatch(/auteur/);
    expect(listingBlocker({ ...ok, otherSeller: true })).toMatch(/auteur/);
    expect(listingBlocker({ ...ok, priceCents: 99 })).toMatch(/entre 1 € et 500 €/);
    expect(listingBlocker({ ...ok, priceCents: 50001 })).toMatch(/entre 1 € et 500 €/);
    expect(listingBlocker({ ...ok, priceCents: 10.5 })).toMatch(/entre 1 € et 500 €/);
    expect(listingBlocker({ ...ok, requiredByCertification: true })).toMatch(/certification/);
    expect(listingBlocker({ ...ok, linkedToCommand: true })).toMatch(/fiche de commande/);
  });

  it('lab vendu : la machine demande un accès, l’énoncé reste libre', () => {
    expect(labLocked({ forSale: true, hasAccess: false })).toBe(true);
    expect(labLocked({ forSale: true, hasAccess: true })).toBe(false);
    expect(labLocked({ forSale: false, hasAccess: false })).toBe(false);
  });

  it('aperçu : seule la première leçon d’un cours vendu est libre', () => {
    expect(lessonLocked({ forSale: true, hasAccess: false, lessonIndex: 0 })).toBe(false);
    expect(lessonLocked({ forSale: true, hasAccess: false, lessonIndex: 1 })).toBe(true);
    expect(lessonLocked({ forSale: true, hasAccess: true, lessonIndex: 5 })).toBe(false);
    expect(lessonLocked({ forSale: false, hasAccess: false, lessonIndex: 5 })).toBe(false);
  });

  it('achat : paiement ouvert, cours en vente, ni le sien ni déjà acquis, renoncement confirmé', () => {
    const ok = { enabled: true, status: 'published' as const, sellerActive: true, isSeller: false, hasAccess: false, waiver: true };
    expect(purchaseBlocker(ok)).toBeNull();
    expect(purchaseBlocker({ ...ok, enabled: false })).toMatch(/pas encore ouvert/);
    expect(purchaseBlocker({ ...ok, status: 'retired' })).toMatch(/pas en vente/);
    expect(purchaseBlocker({ ...ok, sellerActive: false })).toMatch(/pas en vente/);
    expect(purchaseBlocker({ ...ok, isSeller: true })).toMatch(/propre cours/);
    expect(purchaseBlocker({ ...ok, hasAccess: true })).toMatch(/déjà accès/);
    expect(purchaseBlocker({ ...ok, waiver: false })).toMatch(/rétractation/);
    expect(purchaseBlocker({ ...ok, kind: 'lab', isSeller: true })).toBe('C’est votre propre lab.');
    expect(purchaseBlocker({ ...ok, kind: 'quiz', hasAccess: true })).toBe('Vous avez déjà accès à ce pack d’exercices.');
  });

  it('gain du vendeur et versement', () => {
    expect(sellerCents(1250, 70)).toBe(875);
    expect(sellerCents(999, 70)).toBe(699);
    expect(sellerCents(0, 70)).toBe(0);
    const ok = { enabled: true, status: 'active' as const, payoutsEnabled: true, availableCents: 2000, minPayoutCents: 2000 };
    expect(sellerPayoutBlocker(ok)).toBeNull();
    expect(sellerPayoutBlocker({ ...ok, status: 'suspended' })).toMatch(/suspendu/);
    expect(sellerPayoutBlocker({ ...ok, payoutsEnabled: false })).toMatch(/coordonnées/);
    expect(sellerPayoutBlocker({ ...ok, availableCents: 1999 })).toBe('Le solde versable n’atteint pas le minimum (20,00 €).');
  });
});
