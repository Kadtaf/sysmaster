'use client';

import { SessionProvider } from 'next-auth/react';
import type { Locale } from '@/i18n/config';
import { I18nProvider } from '@/i18n/client';

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <I18nProvider locale={locale}>
      <SessionProvider refetchInterval={240}>{children}</SessionProvider>
    </I18nProvider>
  );
}
