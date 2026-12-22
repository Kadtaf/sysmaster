/**
 * Langues de l'interface. Le français est la langue de référence : chaque dictionnaire doit avoir
 * exactement ses clés (vérifié par le compilateur). La langue choisie est gardée dans un cookie ;
 * à la première visite, on suit l'en-tête Accept-Language du navigateur.
 *
 * Les contenus pédagogiques (fiches, cours, causes de diagnostic) restent en français tant qu'ils
 * n'ont pas de traduction relue : seule l'interface change de langue.
 */
export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'fr';
export const LOCALE_COOKIE = 'sysmaster_locale';
/** Un an : le choix survit aux sessions. */
export const LOCALE_COOKIE_MAX_AGE = 365 * 24 * 3600;

export const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English' };
/** Pour Intl (dates, nombres). */
export const INTL_LOCALE: Record<Locale, string> = { fr: 'fr-FR', en: 'en-GB' };

export const isLocale = (v: unknown): v is Locale => typeof v === 'string' && (LOCALES as readonly string[]).includes(v);

/** Cookie d'abord ; sinon la première langue connue de Accept-Language (par ordre de préférence) ; sinon le français. */
export function resolveLocale(cookie: string | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookie)) return cookie;
  const wanted = (acceptLanguage ?? '')
    .split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { lang: (tag ?? '').toLowerCase().split('-')[0], q: q ? Number(q.slice(2)) || 0 : 1, i };
    })
    .filter((x) => x.lang && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  return wanted.map((w) => w.lang).find(isLocale) ?? DEFAULT_LOCALE;
}
