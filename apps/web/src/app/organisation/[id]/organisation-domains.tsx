'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { OrganizationDomainDto, OrganizationSsoDto } from '@sysmaster/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

const field = 'mt-1 w-full rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

/**
 * Domaines de messagerie de l'organisation (gestionnaires) : déclaration, preuve DNS, adhésion libre.
 * Le SSO se rattache par le support SysMaster ; on montre seulement son état.
 */
export function OrganisationDomains({ orgId, domains, sso }: { orgId: string; domains: OrganizationDomainDto[]; sso: OrganizationSsoDto }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.org;
  const time = (iso: string) => new Date(iso).toLocaleString(INTL_LOCALE[locale], { dateStyle: 'short', timeStyle: 'short' });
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
        setError(e instanceof Error ? e.message : t.failed);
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
        ? t.verified(d.domain)
        : t.notFoundDns(d.domain));
    });

  return (
    <Card className="space-y-4">
      <CardTitle>{t.domainsTitle}</CardTitle>
      <CardDescription>
        {t.domainsLeadBefore} <code>ecole.fr</code>{t.domainsLeadAfter}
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
                  <Badge>{d.verifiedAt ? t.domainVerified : t.domainToVerify}</Badge>
                </span>
                <span className="flex flex-wrap gap-2">
                  {!d.verifiedAt && (
                    <Button size="sm" disabled={pending} onClick={() => verify(d)}>{t.verifyNow}</Button>
                  )}
                  <Button variant="outline" size="sm" disabled={pending}
                    onClick={() => confirm(t.removeDomainConfirm(d.domain))
                      && run(() => apiRequest('DELETE', `/organizations/${orgId}/domains/${d.id}`, token))}>
                    {t.remove}
                  </Button>
                </span>
              </div>
              {d.verifiedAt ? (
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1" checked={d.autoJoin} disabled={pending}
                    onChange={(e) => run(() => apiRequest('PATCH', `/organizations/${orgId}/domains/${d.id}`, token, { autoJoin: e.target.checked }))} />
                  <span>
                    {t.autoJoinBefore} <code>@{d.domain}</code> {t.autoJoinAfter}
                  </span>
                </label>
              ) : (
                <div className="space-y-1 text-muted-foreground">
                  <p>{t.dnsHelp}</p>
                  <dl className="grid gap-1 rounded-md bg-muted p-2 font-mono text-xs sm:grid-cols-[auto_1fr]">
                    <dt>{t.dnsType}</dt><dd>TXT</dd>
                    <dt>{t.dnsName}</dt><dd className="break-all">{d.txtName}</dd>
                    <dt>{t.dnsValue}</dt><dd className="break-all">{d.txtValue}</dd>
                  </dl>
                  {d.lastCheckedAt && <p className="text-xs">{t.lastCheck(time(d.lastCheckedAt))}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <label className="block grow text-sm font-medium">
          {t.newDomain}
          <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="ecole.fr" className={field} autoComplete="off" />
        </label>
        <Button type="submit" disabled={pending}>{t.declare}</Button>
      </form>

      <div className="rounded-md border p-3 text-sm">
        <p className="font-medium">{t.ssoTitle}</p>
        {sso.idpAlias ? (
          <p className="mt-1 text-muted-foreground">
            {t.ssoActive}
            {sso.enforced && t.ssoEnforced}
          </p>
        ) : (
          <p className="mt-1 text-muted-foreground">
            {t.ssoNone}
          </p>
        )}
      </div>
    </Card>
  );
}
