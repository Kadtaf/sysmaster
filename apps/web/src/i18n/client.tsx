'use client';

import { createContext, useContext } from 'react';
import { DEFAULT_LOCALE, type Locale } from './config';
import { messages, type Messages } from './messages';

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** La langue vient du serveur (cookie ou Accept-Language) ; les dictionnaires, simples modules, sont importés ici. */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

/** Pour les composants client : `const { t, locale } = useI18n()`. */
export function useI18n(): { locale: Locale; t: Messages } {
  const locale = useContext(LocaleContext);
  return { locale, t: messages[locale] };
}
