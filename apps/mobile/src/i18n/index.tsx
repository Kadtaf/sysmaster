import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en } from './en';
import { fr, type Messages } from './fr';

export type Locale = 'fr' | 'en';
export const LOCALES: readonly Locale[] = ['fr', 'en'];
export const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English' };
export const INTL_LOCALE: Record<Locale, string> = { fr: 'fr-FR', en: 'en-GB' };
export const messages: Record<Locale, Messages> = { fr, en };
export type { Messages };

/** Clé du choix de langue, gardé sur le téléphone. */
export const LOCALE_KEY = 'sysmaster_locale';

const isLocale = (v: unknown): v is Locale => v === 'fr' || v === 'en';

/** Langue du téléphone : français ou anglais s'il les demande, sinon le français (comme le site). */
export function deviceLocale(tag: string | undefined = safeDeviceTag()): Locale {
  const lang = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  return lang === 'en' ? 'en' : 'fr';
}

function safeDeviceTag(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return undefined;
  }
}

/**
 * Langue en cours, lisible hors de React : le client de l'API l'envoie dans Accept-Language pour
 * recevoir ses messages dans la même langue.
 */
let current: Locale = 'fr';
export const currentLocale = (): Locale => current;

export interface LocaleStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

interface I18nValue {
  locale: Locale;
  t: Messages;
  setLocale: (l: Locale) => void;
}

/** Sans fournisseur (tests de composants), l'application est en français. */
const I18nContext = createContext<I18nValue>({ locale: 'fr', t: fr, setLocale: () => {} });

export function I18nProvider({ store, initial, children }: { store?: LocaleStore; initial?: Locale; children: ReactNode }) {
  const [locale, setState] = useState<Locale>(() => (current = initial ?? deviceLocale()));

  // Un choix fait dans l'onglet Compte l'emporte sur la langue du téléphone.
  useEffect(() => {
    if (!store) return;
    let live = true;
    store.get(LOCALE_KEY).then((saved) => {
      if (live && isLocale(saved)) setState((current = saved));
    }, () => {});
    return () => { live = false; };
  }, [store]);

  const setLocale = useCallback((l: Locale) => {
    current = l;
    setState(l);
    void store?.set(LOCALE_KEY, l).catch(() => {});
  }, [store]);

  const value = useMemo(() => ({ locale, t: messages[locale], setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
