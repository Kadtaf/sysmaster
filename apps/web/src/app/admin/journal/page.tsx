import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { AuditPageDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { authOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';
type Param = string | string[] | undefined;
type Props = { searchParams: Promise<{ area?: Param; target?: Param; before?: Param }> };
const one = (v: Param) => (Array.isArray(v) ? v[0] : v) ?? '';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.audit.title, robots: { index: false } };
}

/** Journal d'audit : qui a fait quoi, quand. Lecture seule. */
export default async function AuditLogPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/admin/journal');
  if (!session.user?.roles?.some((r) => r === 'admin' || r === 'super_admin')) notFound();
  const params = await searchParams;
  // Filtres repris de l'adresse : une valeur mal formée est ignorée plutôt que de casser la page.
  const area = /^[a-z_]{1,40}$/.test(one(params.area)) ? one(params.area) : '';
  const before = /^\d{1,18}$/.test(one(params.before)) ? one(params.before) : '';
  const target = one(params.target).trim();
  let log: AuditPageDto | null;
  try {
    log = await apiGet<AuditPageDto>(`/admin/audit-log?${new URLSearchParams({ area, target, before })}`, session.accessToken);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!log) redirect('/connexion?callbackUrl=/admin/journal');
  const { t: all, locale } = await getI18n();
  const t = all.admin.audit;
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_LOCALE[locale], { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead}</p>
      </div>
      <form action="/admin/journal" className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">{t.area}
          <select name="area" defaultValue={area} className="mt-1 block rounded-md border bg-card p-2 text-sm font-normal">
            <option value="">{t.allAreas}</option>
            {log.areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="min-w-56 flex-1 text-sm font-medium">{t.target}
          <input name="target" defaultValue={target} maxLength={200} autoComplete="off" className="mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal" />
        </label>
        <Button type="submit">{t.filter}</Button>
      </form>
      {log.items.length === 0 && <CardDescription>{t.none}</CardDescription>}
      <ul className="space-y-3">
        {log.items.map((e) => (
          <li key={e.id}>
            <Card className="space-y-1 text-sm">
              <h2 className="font-mono font-semibold break-all">{e.action}</h2>
              <p className="text-muted-foreground"><time dateTime={e.at}>{when(e.at)} UTC</time> · {e.actor?.name ?? t.system}</p>
              <p className="break-all">{e.targetType}{e.targetId && <> · <span className="font-mono">{e.targetId}</span></>}</p>
              {Object.keys(e.metadata).length > 0 && (
                <dl className="space-y-0.5 text-xs text-muted-foreground">
                  {Object.entries(e.metadata).map(([k, v]) => (
                    <div key={k} className="break-all"><dt className="inline font-mono">{k}{' : '}</dt><dd className="inline">{typeof v === 'string' ? v : JSON.stringify(v)}</dd></div>
                  ))}
                </dl>
              )}
            </Card>
          </li>
        ))}
      </ul>
      {log.nextBefore && <Link href={`/admin/journal?${new URLSearchParams({ area, target, before: log.nextBefore })}`} className="text-sm underline underline-offset-4">{t.older}</Link>}
    </div>
  );
}
