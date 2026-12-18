'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { JoinableOrganizationDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { organizationKindLabel } from '@/lib/labels';

/** Organisations ouvertes au domaine de l'adresse vérifiée (ou à la connexion par leur SSO). */
export function JoinOrganisation({ orgs }: { orgs: JoinableOrganizationDto[] }) {
  const { data: session } = useSession();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const join = (o: JoinableOrganizationDto) =>
    startTransition(async () => {
      setError(null);
      try {
        await apiRequest('POST', `/organizations/${o.id}/join`, session?.accessToken);
        router.push(`/organisation/${o.id}`);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Impossible de rejoindre');
      }
    });

  return (
    <section aria-labelledby="joinable-title" className="space-y-3">
      <h2 id="joinable-title" className="text-xl font-semibold">Votre établissement est sur SysMaster</h2>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {orgs.map((o) => (
        <Card key={o.id} className="space-y-2">
          <CardTitle>{o.name} · {organizationKindLabel[o.kind]}</CardTitle>
          <CardDescription>
            {o.via === 'sso' ? 'Vous êtes connecté par le compte de cet établissement.' : `Il accueille les adresses vérifiées @${o.domain}.`}
            {' '}En le rejoignant, vous recevez l’accès donné par sa licence, et ses gestionnaires et formateurs voient votre progression
            (niveau, leçons, labs, parcours, certifications), jamais vos conversations avec l’assistant, vos diagnostics ni vos messages.
          </CardDescription>
          {o.seatAvailable ? (
            <Button onClick={() => join(o)} disabled={pending}>Rejoindre {o.name}</Button>
          ) : (
            <p className="text-sm">Plus aucun siège libre pour l’instant : contactez un gestionnaire de l’établissement.</p>
          )}
        </Card>
      ))}
    </section>
  );
}
