'use client';

import { SessionProvider } from 'next-auth/react';
import type { Locale } from '@/i18n/config';
import { I18nProvider } from '@/i18n/client';

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <I18nProvider locale={locale}>
      {/* 60 s, sous la marge de rafraîchissement (JWT_REFRESH_MARGIN_S, lib/auth) : le jeton n'expire jamais entre deux lectures. */}
      <SessionProvider refetchInterval={60}>{children}</SessionProvider>
    </I18nProvider>
  );
}
