'use client';

import Link from 'next/link';
import { signIn, useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { InvitationDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

export function ClaimInvitation({ invitation, signedIn }: { invitation: InvitationDto; signedIn: boolean }) {
  const { data: session } = useSession();
  const t = useI18n().t.referral;
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!invitation.valid) {
    return (
      <Card>
        <CardTitle>{t.invalid}</CardTitle>
        <CardDescription>
          {t.invalidLead} <Link href="/tarifs" className="link">{t.discover}</Link>.
        </CardDescription>
      </Card>
    );
  }

  const claim = () =>
    startTransition(async () => {
      setError(null);
      try {
        await apiRequest('POST', '/me/referral', session?.accessToken, { code: invitation.code });
        setDone(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : t.failed);
      }
    });

  return (
    <Card className="space-y-4">
      <div>
        <CardTitle>{t.recommends(invitation.invitedBy ?? '')}</CardTitle>
        <CardDescription>
          {t.lead(invitation.invitedBy ?? '')}
        </CardDescription>
      </div>
      {done ? (
        <p role="status" className="text-sm">{t.accepted} <Link href="/tarifs" className="link">{t.seePlans}</Link></p>
      ) : (
        <>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          {signedIn ? (
            <Button onClick={claim} disabled={pending}>{t.accept}</Button>
          ) : (
            <Button onClick={() => signIn('keycloak', { callbackUrl: `/invitation/${encodeURIComponent(invitation.code)}` })}>
              {t.signIn}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">{t.newOnly}</p>
        </>
      )}
    </Card>
  );
}
