/** Affichage des prix ; les libellés des états d'abonnement sont dans les messages (i18n). */
export function formatPrice(cents: number, currency = 'EUR', intlLocale = 'fr-FR'): string {
  return new Intl.NumberFormat(intlLocale, { style: 'currency', currency }).format(cents / 100);
}

