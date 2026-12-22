'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { INVITABLE_ROLES } from '@sysmaster/contracts';
import type { OrganizationDetailDto, OrganizationInvitationDto, OrganizationProgressDto, OrganizationRole, LicenceOfferDto } from '@sysmaster/contracts';
import { LicencePurchase } from './licence-purchase';
import { OrganisationDomains } from './organisation-domains';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { publicApiBase } from '@/lib/api-base';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

const field = 'mt-1 w-full rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

function CopyLink({ link }: { link: string }) {
  const t = useI18n().t.org;
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void navigator.clipboard.writeText(link).then(() => setDone(true))}
    >
      {done ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {done ? t.linkCopied : t.copyLink}
    </Button>
  );
}

export function OrganisationView({ org, progress, myId, offer, payment, salesEmail }: {
  org: OrganizationDetailDto; progress: OrganizationProgressDto | null; myId: string; offer: LicenceOfferDto | null; payment: string | null;
  salesEmail: string | null;
}) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.org;
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'long' }) : '—');
  const token = session?.accessToken;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [emails, setEmails] = useState('');
  const [role, setRole] = useState<(typeof INVITABLE_ROLES)[number]>('member');
  const [sent, setSent] = useState<{ invitations: OrganizationInvitationDto[]; skipped: string[] } | null>(null);
  const free = org.seats - org.seatsUsed;

  const run = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      setError(null);
      try {
        await fn();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : t.failed);
      }
    });

  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    const list = emails.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!list.length) return;
    run(async () => {
      const res = await apiRequest<{ invitations: OrganizationInvitationDto[]; skipped: string[] }>('POST', `/organizations/${org.id}/invitations`, token, { emails: list, role });
      setSent(res);
      setEmails('');
    });
  };

  const downloadCsv = () =>
    run(async () => {
      const res = await fetch(`${publicApiBase}/organizations/${org.id}/progress.csv`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(t.exportFailed);
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: t.csvName(org.slug) });
      a.click();
      URL.revokeObjectURL(url);
    });

  const leave = () => {
    if (!confirm(t.leaveConfirm(org.name))) return;
    run(async () => {
      await apiRequest('DELETE', `/organizations/${org.id}/members/${myId}`, token);
      router.push('/organisation');
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-bold">{org.name}</h1>
          <Badge>{t.kinds[org.kind]}</Badge>
        </div>
        <p className="mt-2 text-muted-foreground">
          {t.yourRole(t.roles[org.role] ?? org.role, t.licenceStates[org.licence.state] ?? org.licence.state)}
          {org.licence.endsAt && t.ends(date(org.licence.endsAt))}.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <Card>
        <CardTitle>{t.seats}</CardTitle>
        <p className="mt-2 text-2xl font-semibold">{org.seatsUsed} / {org.seats}</p>
        <CardDescription>
          {t.seatsLead}
        </CardDescription>
      </Card>

      {payment === 'ok' && (
        <p role="status" className="rounded-md border p-3 text-sm">
          {t.seatsPaid}
        </p>
      )}
      {payment === 'annule' && <p role="status" className="rounded-md border p-3 text-sm">{t.cancelled}</p>}
      {org.canManage && offer && <LicencePurchase orgId={org.id} offer={offer} endsAt={org.licence.endsAt} salesEmail={salesEmail} />}

      {org.canManage && (
        <Card className="space-y-4">
          <CardTitle>{t.invite}</CardTitle>
          <form onSubmit={invite} className="space-y-3">
            <label className="block text-sm font-medium">
              {t.emails}
              <textarea rows={4} value={emails} onChange={(e) => setEmails(e.target.value)} className={field} autoComplete="off" />
            </label>
            <label className="block text-sm font-medium">
              {t.role}
              <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={field}>
                {INVITABLE_ROLES.map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
              </select>
            </label>
            <p className="text-xs text-muted-foreground">
              {t.freeSeats(free)} {t.inviteNote}
            </p>
            <Button type="submit" disabled={pending || free <= 0 || org.licence.state !== 'active'}>{t.inviteButton}</Button>
          </form>
          {sent && (
            <div role="status" className="space-y-2 rounded-md border p-3 text-sm">
              <p className="font-medium">{t.created(sent.invitations.length)}</p>
              {sent.skipped.length > 0 && <p>{t.skipped(sent.skipped.join(', '))}</p>}
              <ul className="space-y-2">
                {sent.invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-2">
                    <span className="break-all">{i.email}</span>
                    {i.emailed ? <Badge>{t.emailed}</Badge> : i.link && <CopyLink link={i.link} />}
                  </li>
                ))}
              </ul>
              {sent.invitations.some((i) => !i.emailed) && (
                <p className="text-xs text-muted-foreground">{t.linksNote}</p>
              )}
            </div>
          )}
          {org.invitations.length > 0 && (
            <div>
              <h2 className="text-base font-semibold">{t.pending}</h2>
              <ul className="mt-2 divide-y rounded-md border text-sm">
                {org.invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <span className="break-all">{i.email} · {t.expires(t.roles[i.role] ?? i.role, date(i.expiresAt))}</span>
                    <Button variant="outline" size="sm" disabled={pending}
                      onClick={() => run(() => apiRequest('DELETE', `/organizations/${org.id}/invitations/${i.id}`, token))}>
                      {t.cancel}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {org.canManage && <OrganisationDomains orgId={org.id} domains={org.domains} sso={org.sso} />}

      <Card>
        <CardTitle>{t.members(org.members.length)}</CardTitle>
        <ul className="mt-3 divide-y text-sm">
          {org.members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <span className="font-medium">{m.displayName}</span>
                {m.email && <span className="text-muted-foreground"> · {m.email}</span>}
              </span>
              {org.canManage && m.role !== 'org_owner' && m.userId !== myId ? (
                <span className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`role-${m.userId}`}>{t.roleOf(m.displayName)}</label>
                  <select id={`role-${m.userId}`} value={m.role} disabled={pending} className="rounded-md border bg-card p-1 text-sm"
                    onChange={(e) => run(() => apiRequest('PATCH', `/organizations/${org.id}/members/${m.userId}`, token, { role: e.target.value as OrganizationRole }))}>
                    {INVITABLE_ROLES.map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
                  </select>
                  <Button variant="outline" size="sm" disabled={pending}
                    onClick={() => confirm(t.removeConfirm(m.displayName)) && run(() => apiRequest('DELETE', `/organizations/${org.id}/members/${m.userId}`, token))}>
                    {t.remove}
                  </Button>
                </span>
              ) : (
                <Badge>{t.roles[m.role]}</Badge>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {progress && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{t.progress}</CardTitle>
            <Button variant="outline" size="sm" onClick={downloadCsv} disabled={pending}>
              <Download className="size-4" aria-hidden /> {t.exportCsv}
            </Button>
          </div>
          <CardDescription>
            {t.progressLead}
          </CardDescription>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t.progressTable}>
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">{t.cols.name}</th>
                  <th scope="col" className="py-2 pr-3 font-medium">{t.cols.level}</th>
                  <th scope="col" className="py-2 pr-3 font-medium">{t.cols.lessons}</th>
                  <th scope="col" className="py-2 pr-3 font-medium">{t.cols.labs}</th>
                  <th scope="col" className="py-2 pr-3 font-medium">{t.cols.paths}</th>
                  <th scope="col" className="py-2 pr-3 font-medium">{t.cols.certs}</th>
                  <th scope="col" className="py-2 font-medium">{t.cols.last}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {progress.members.map((m) => (
                  <tr key={m.userId}>
                    <th scope="row" className="py-2 pr-3 font-medium">{m.displayName}</th>
                    <td className="py-2 pr-3">{m.level} ({m.totalXp} XP)</td>
                    <td className="py-2 pr-3">{m.lessonsCompleted}</td>
                    <td className="py-2 pr-3">{m.labsSolved}</td>
                    <td className="py-2 pr-3">{m.paths.map((p) => t.pathProgress(p.title, Boolean(p.completedAt), p.progressPct)).join(' · ') || '—'}</td>
                    <td className="py-2 pr-3">{m.certificates.map((c) => c.title).join(', ') || '—'}</td>
                    <td className="py-2">{m.lastActivity ? date(m.lastActivity) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {org.role !== 'org_owner' && (
        <Button variant="outline" onClick={leave} disabled={pending}>{t.leave}</Button>
      )}
    </div>
  );
}
