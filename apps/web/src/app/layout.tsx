import type { Metadata } from 'next';
import Link from 'next/link';
import { Providers } from '@/components/providers';
import { SiteHeader } from '@/components/site-header';
import { getI18n } from '@/i18n/server';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { default: t.meta.title, template: '%s · SysMaster' }, description: t.meta.description };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, t } = await getI18n();
  return (
    <html lang={locale}>
      <body className="min-h-screen font-sans antialiased">
        <a
          href="#contenu"
          className="sr-only rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
        >
          {t.layout.skipToContent}
        </a>
        <Providers locale={locale}>
          <SiteHeader />
          <main id="contenu" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-10 focus:outline-none">
            {children}
          </main>
          <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-10 text-sm text-muted-foreground print:hidden">
            <span>
              {t.layout.tagline}
              {locale !== 'fr' && <> {t.layout.contentTranslated}</>}
            </span>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <Link href="/marketplace" className="hover:underline">{t.layout.marketplace}</Link>
              <Link href="/confidentialite" className="hover:underline">{t.layout.privacy}</Link>
            </span>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
