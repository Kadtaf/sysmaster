'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { JoinableOrganizationDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

/** Organisations ouvertes au domaine de l'adresse vérifiée (ou à la connexion par leur SSO). */
export function JoinOrganisation({ orgs }: { orgs: JoinableOrganizationDto[] }) {
  const { data: session } = useSession();
  const t = useI18n().t.org;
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
        setError(e instanceof Error ? e.message : t.joinFailed);
      }
    });

  return (
    <section aria-labelledby="joinable-title" className="space-y-3">
      <h2 id="joinable-title" className="text-xl font-semibold">{t.joinableTitle}</h2>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {orgs.map((o) => (
        <Card key={o.id} className="space-y-2">
          <CardTitle>{o.name} · {t.kinds[o.kind]}</CardTitle>
          <CardDescription>
            {o.via === 'sso' ? t.viaSso : t.viaDomain(o.domain ?? '')}
            {' '}{t.joinLead}
          </CardDescription>
          {o.seatAvailable ? (
            <Button onClick={() => join(o)} disabled={pending}>{t.join(o.name)}</Button>
          ) : (
            <p className="text-sm">{t.noSeat}</p>
          )}
        </Card>
      ))}
    </section>
  );
}
