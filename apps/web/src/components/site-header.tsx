import Link from 'next/link';
import { Cpu } from 'lucide-react';
import { AuthButton } from '@/components/auth-button';
import { LanguageSwitcher } from '@/components/language-switcher';
import { NavLinks } from '@/components/nav-links';
import { getI18n } from '@/i18n/server';

export async function SiteHeader() {
  const { t } = await getI18n();
  const links = [
    { href: '/parcours', label: t.nav.paths },
    { href: '/commandes', label: t.nav.knowledgeBase },
    { href: '/diagnostic', label: t.nav.diagnostic },
    { href: '/labs', label: t.nav.labs },
    { href: '/certifications', label: t.nav.certifications },
    { href: '/communaute', label: t.nav.community },
    { href: '/assistant', label: t.nav.assistant },
    { href: '/classement', label: t.nav.leaderboard },
    { href: '/tarifs', label: t.nav.pricing },
  ];
  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur print:hidden">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3" aria-label={t.nav.label}>
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Cpu className="size-5 text-primary" aria-hidden />
          SysMaster
        </Link>
        <NavLinks links={links} />
        <div className="ml-auto flex items-center gap-3">
          <LanguageSwitcher />
          <AuthButton />
        </div>
      </nav>
    </header>
  );
}
