'use client';

import Link from 'next/link';
import { signIn, useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { InvitationDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';

export function ClaimInvitation({ invitation, signedIn }: { invitation: InvitationDto; signedIn: boolean }) {
  const { data: session } = useSession();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!invitation.valid) {
    return (
      <Card>
        <CardTitle>Lien d’invitation non valable</CardTitle>
        <CardDescription>
          Ce lien n’existe pas ou n’est plus actif. Vous pouvez tout de même <Link href="/tarifs" className="link">découvrir SysMaster</Link>.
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
        setError(e instanceof Error ? e.message : 'Invitation impossible à accepter');
      }
    });

  return (
    <Card className="space-y-4">
      <div>
        <CardTitle>{invitation.invitedBy} vous recommande SysMaster</CardTitle>
        <CardDescription>
          Académie, labs, assistant et diagnostic pour l’administration système. En acceptant, {invitation.invitedBy} touchera une commission
          sur vos premiers mois d’abonnement si vous vous abonnez. Cela ne change rien à votre prix, et {invitation.invitedBy} ne verra jamais
          votre nom ni votre activité.
        </CardDescription>
      </div>
      {done ? (
        <p role="status" className="text-sm">Invitation acceptée. <Link href="/tarifs" className="link">Voir les offres</Link></p>
      ) : (
        <>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          {signedIn ? (
            <Button onClick={claim} disabled={pending}>Accepter l’invitation</Button>
          ) : (
            <Button onClick={() => signIn('keycloak', { callbackUrl: `/invitation/${encodeURIComponent(invitation.code)}` })}>
              Créer un compte ou se connecter
            </Button>
          )}
          <p className="text-xs text-muted-foreground">Réservé aux nouveaux comptes qui ne se sont jamais abonnés.</p>
        </>
      )}
    </Card>
  );
}
