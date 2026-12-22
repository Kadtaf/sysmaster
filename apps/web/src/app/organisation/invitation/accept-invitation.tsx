'use client';

import { useRouter } from 'next/navigation';
import { signIn, useSession } from 'next-auth/react';
import { useEffect, useState, useTransition } from 'react';
import type { InvitationPreviewDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiPost } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

export function AcceptInvitation({ token, signedIn }: { token: string; signedIn: boolean }) {
  const { data: session } = useSession();
  const t = useI18n().t.org;
  const notFoundText = t.notFound;
  const router = useRouter();
  const [preview, setPreview] = useState<InvitationPreviewDto | null>(null);
  const [error, setError] = useState<string | null>(token.length < 20 ? t.incompleteLink : null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (token.length < 20) return;
    apiPost<InvitationPreviewDto>('/organizations/invitations/preview', undefined, { token })
      .then(setPreview)
      .catch(() => setError(notFoundText));
  }, [token, notFoundText]);

  const accept = () =>
    startTransition(async () => {
      setError(null);
      try {
        const { organizationId } = await apiPost<{ organizationId: string }>('/organizations/invitations/accept', session?.accessToken, { token });
        router.push(`/organisation/${organizationId}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : t.acceptFailed);
      }
    });

  if (error && !preview) return <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>;
  if (!preview) return <p className="text-sm text-muted-foreground">{t.loading}</p>;

  return (
    <Card className="space-y-4">
      <div>
        <CardTitle>{preview.organization}</CardTitle>
        <CardDescription>
          {t.invitedAs(t.kinds[preview.kind] ?? preview.kind, (t.roles[preview.role] ?? preview.role).toLowerCase(), preview.emailHint)}
        </CardDescription>
      </div>
      {preview.state !== 'pending' ? (
        <p role="status" className="text-sm">{t.states[preview.state]}</p>
      ) : (
        <>
          <div className="space-y-2 text-sm">
            <p>{t.offersPro}</p>
            <p>{t.sees}</p>
          </div>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          {signedIn ? (
            <Button onClick={accept} disabled={pending}>{t.acceptJoin}</Button>
          ) : (
            <Button onClick={() => signIn('keycloak', { callbackUrl: `/organisation/invitation?token=${encodeURIComponent(token)}` })}>
              {t.signInInvited}
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
