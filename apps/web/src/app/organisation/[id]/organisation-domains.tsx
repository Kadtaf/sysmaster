'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { OrganizationDomainDto, OrganizationSsoDto } from '@sysmaster/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';

const field = 'mt-1 w-full rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';
const time = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

/**
 * Domaines de messagerie de l'organisation (gestionnaires) : déclaration, preuve DNS, adhésion libre.
 * Le SSO se rattache par le support SysMaster ; on montre seulement son état.
 */
export function OrganisationDomains({ orgId, domains, sso }: { orgId: string; domains: OrganizationDomainDto[]; sso: OrganizationSsoDto }) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [domain, setDomain] = useState('');

  const run = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      setError(null);
      setNotice(null);
      try {
        await fn();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Opération impossible');
      }
    });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!domain.trim()) return;
    run(async () => {
      await apiRequest('POST', `/organizations/${orgId}/domains`, token, { domain });
      setDomain('');
    });
  };

  const verify = (d: OrganizationDomainDto) =>
    run(async () => {
      const res = await apiRequest<OrganizationDomainDto>('POST', `/organizations/${orgId}/domains/${d.id}/verify`, token);
      setNotice(res.verifiedAt
        ? `${d.domain} est vérifié.`
        : `Enregistrement introuvable pour ${d.domain}. La propagation DNS peut prendre jusqu’à quelques heures : réessayez plus tard.`);
    });

  return (
    <Card className="space-y-4">
      <CardTitle>Domaines et connexion d’établissement</CardTitle>
      <CardDescription>
        Déclarez le domaine de vos adresses professionnelles (par exemple <code>ecole.fr</code>) et prouvez que vous le contrôlez.
        Une fois vérifié, vous pouvez laisser les personnes dont l’adresse vérifiée est sur ce domaine rejoindre l’organisation
        sans invitation, dans la limite des sièges.
      </CardDescription>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}

      {domains.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {domains.map((d) => (
            <li key={d.id} className="space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium">
                  {d.domain}
                  <Badge>{d.verifiedAt ? 'vérifié' : 'à vérifier'}</Badge>
                </span>
                <span className="flex flex-wrap gap-2">
                  {!d.verifiedAt && (
                    <Button size="sm" disabled={pending} onClick={() => verify(d)}>Vérifier maintenant</Button>
                  )}
                  <Button variant="outline" size="sm" disabled={pending}
                    onClick={() => confirm(`Retirer ${d.domain} ? Les membres restent ; seules les nouvelles arrivées par ce domaine cessent.`)
                      && run(() => apiRequest('DELETE', `/organizations/${orgId}/domains/${d.id}`, token))}>
                    Retirer
                  </Button>
                </span>
              </div>
              {d.verifiedAt ? (
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1" checked={d.autoJoin} disabled={pending}
                    onChange={(e) => run(() => apiRequest('PATCH', `/organizations/${orgId}/domains/${d.id}`, token, { autoJoin: e.target.checked }))} />
                  <span>
                    Laisser rejoindre sans invitation les adresses vérifiées <code>@{d.domain}</code> (rôle membre, un siège chacune).
                  </span>
                </label>
              ) : (
                <div className="space-y-1 text-muted-foreground">
                  <p>Chez l’hébergeur DNS du domaine, ajoutez cet enregistrement, puis cliquez sur « Vérifier maintenant » :</p>
                  <dl className="grid gap-1 rounded-md bg-muted p-2 font-mono text-xs sm:grid-cols-[auto_1fr]">
                    <dt>Type</dt><dd>TXT</dd>
                    <dt>Nom</dt><dd className="break-all">{d.txtName}</dd>
                    <dt>Valeur</dt><dd className="break-all">{d.txtValue}</dd>
                  </dl>
                  {d.lastCheckedAt && <p className="text-xs">Dernière recherche : {time(d.lastCheckedAt)}.</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <label className="block grow text-sm font-medium">
          Nouveau domaine
          <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="ecole.fr" className={field} autoComplete="off" />
        </label>
        <Button type="submit" disabled={pending}>Déclarer</Button>
      </form>

      <div className="rounded-md border p-3 text-sm">
        <p className="font-medium">Connexion par le compte de l’établissement (SSO)</p>
        {sso.idpAlias ? (
          <p className="mt-1 text-muted-foreground">
            Active. Les personnes de vos domaines vérifiés choisissent « Connexion entreprise ou école » et passent par votre fournisseur
            d’identité ; elles peuvent ensuite rejoindre l’organisation sans invitation.
            {sso.enforced && ' Elle est obligatoire : la connexion par mot de passe est refusée pour ces adresses.'}
          </p>
        ) : (
          <p className="mt-1 text-muted-foreground">
            Pas encore configurée. Pour brancher Microsoft Entra ID, Google Workspace ou tout fournisseur SAML ou OpenID Connect,
            vérifiez d’abord votre domaine, puis écrivez au support SysMaster.
          </p>
        )}
      </div>
    </Card>
  );
}
