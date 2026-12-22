import type { Metadata } from 'next';
import { Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { SignInButton } from './sign-in-button';
import { SsoSignIn } from './sso-sign-in';
import { getI18n } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.signIn.title };
}


export default async function SignInPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string; entreprise?: string }> }) {
  const { callbackUrl, error, entreprise } = await searchParams;
  const { t } = await getI18n();
  const points = [
    { icon: Fingerprint, ...t.signIn.points.passkeys },
    { icon: ShieldCheck, ...t.signIn.points.mfa },
    { icon: KeyRound, ...t.signIn.points.existing },
  ];
  // N'accepter qu'un chemin interne, pour éviter une redirection ouverte vers un site tiers.
  const target = callbackUrl?.startsWith('/') && !callbackUrl.startsWith('//') ? callbackUrl : '/compte';
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-bold">{t.signIn.title}</h1>
      <p className="mt-2 text-muted-foreground">
        {t.signIn.lead}
      </p>
      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red-300 p-3 text-sm text-red-700 dark:text-red-300">
          {t.signIn.failed}
        </p>
      )}
      {entreprise === 'requis' && (
        <p role="alert" className="mt-4 rounded-md border p-3 text-sm">
          {t.signIn.ssoRequired}
        </p>
      )}
      <div className="mt-6">
        <SignInButton callbackUrl={target} />
      </div>
      <Card className="mt-8 p-5">
        <CardTitle className="text-base">{t.signIn.ssoTitle}</CardTitle>
        <CardDescription className="mb-3">
          {t.signIn.ssoText}
        </CardDescription>
        <SsoSignIn callbackUrl={callbackUrl ? target : '/organisation'} />
      </Card>
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {points.map(({ icon: Icon, title, text }) => (
          <Card key={title} className="p-5">
            <Icon className="size-5 text-primary" aria-hidden />
            <CardTitle className="mt-2 text-base">{title}</CardTitle>
            <CardDescription>{text}</CardDescription>
          </Card>
        ))}
      </div>
    </div>
  );
}
