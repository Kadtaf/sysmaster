'use client';

import Link from 'next/link';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { Award, LayoutDashboard, LogIn, LogOut, PenLine, ShieldCheck, UserRound } from 'lucide-react';
import { EDITORIAL_ROLES, MODERATOR_ROLES } from '@/lib/labels';
import { Button, buttonVariants } from '@/components/ui/button';
import { NotificationBell } from '@/components/notification-bell';
import { useI18n } from '@/i18n/client';

export async function federatedSignOut(next?: string) {
  const res = await fetch(`/api/auth/federated-logout${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  const { url } = (await res.json()) as { url: string };
  await signOut({ redirect: false });
  window.location.href = url;
}

export function AuthButton() {
  const { data: session, status } = useSession();
  const { locale, t } = useI18n();
  // La page de connexion Keycloak s'affiche dans la langue choisie.
  const signInHere = () => signIn('keycloak', undefined, { ui_locales: locale });

  // Session Keycloak expirée ou révoquée : on repasse par la connexion plutôt que d'échouer en silence.
  useEffect(() => {
    if (session?.error === 'RefreshFailed') void signIn('keycloak', undefined, { ui_locales: locale });
  }, [session?.error, locale]);

  if (status === 'loading') return <span className="h-8 w-24" aria-hidden />;
  if (!session) {
    return (
      <Button size="sm" onClick={() => void signInHere()}>
        <LogIn className="size-4" aria-hidden /> {t.auth.signIn}
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {session.user?.roles?.some((r) => EDITORIAL_ROLES.includes(r)) && (
        <Link href="/editorial" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          <PenLine className="size-4" aria-hidden /> <span className="sr-only sm:not-sr-only">{t.auth.editorial}</span>
        </Link>
      )}
      {session.user?.roles?.some((r) => MODERATOR_ROLES.includes(r)) && (
        <Link href="/communaute/moderation" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          <ShieldCheck className="size-4" aria-hidden /> <span className="sr-only sm:not-sr-only">{t.auth.moderation}</span>
        </Link>
      )}
      <NotificationBell />
      <Link href="/tableau-de-bord" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <LayoutDashboard className="size-4" aria-hidden /> <span className="sr-only sm:not-sr-only">{t.auth.dashboard}</span>
      </Link>
      <Link href="/mes-certifications" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <Award className="size-4" aria-hidden /> <span className="sr-only sm:not-sr-only">{t.auth.myCertificates}</span>
      </Link>
      <Link href="/compte" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <UserRound className="size-4" aria-hidden /> {session.user?.name ?? t.auth.myAccount}
      </Link>
      <Button variant="outline" size="sm" onClick={() => void federatedSignOut()} aria-label={t.auth.signOut} title={t.auth.signOut}>
        <LogOut className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
