import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { AdminCertificatePageDto, AdminCertificationDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { authOptions } from '@/lib/auth';
import { RevokeCertificate } from './revoke-certificate';

export const dynamic = 'force-dynamic';
type Props = { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.certifications.title, robots: { index: false } };
}

/** État des référentiels de chaque certification, et recherche des certificats délivrés. */
export default async function AdminCertificationsPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/admin/certifications');
  if (!session.user?.roles?.some((r) => r === 'admin' || r === 'super_admin')) notFound();
  const params = await searchParams;
  const q = one(params.q);
  const page = Math.max(1, Number.parseInt(one(params.page), 10) || 1);
  let certs: AdminCertificationDto[] | null;
  let issued: AdminCertificatePageDto | null;
  try {
    [certs, issued] = await Promise.all([
      apiGet<AdminCertificationDto[]>('/admin/certifications', session.accessToken),
      apiGet<AdminCertificatePageDto>(`/admin/certificates?q=${encodeURIComponent(q)}&page=${page}`, session.accessToken),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const { t: all, locale } = await getI18n();
  const t = all.admin.certifications;
  const day = (iso: string) => new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'medium', timeZone: 'UTC' });
  const pageHref = (p: number) => `/admin/certifications?${new URLSearchParams({ q, page: String(p) })}#certificats`;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead}</p>
        <Link href="/admin/journal?area=assessment" className="mt-2 inline-block text-sm underline underline-offset-4">{t.seeLog}</Link>
      </div>

      <section aria-labelledby="referentiels" className="space-y-3">
        <h2 id="referentiels" className="text-xl font-semibold">{t.frameworks}</h2>
        <ul className="space-y-3">
          {(certs ?? []).map((c) => (
            <li key={c.code}>
              <Card className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">{c.title}</h3>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-mono">{c.code}</span> · {all.labels.tier[c.tier]} · {c.published ? t.publishedOn(c.published.version, day(c.published.publishedAt)) : t.notPublished}
                    {c.draftVersion !== null && ` · ${t.draftWaiting(c.draftVersion)}`} · {t.certificateCount(c.certificates)}
                  </p>
                </div>
                <Link href={`/admin/certifications/${c.code}`} className={buttonVariants({ variant: 'outline', size: 'sm' })} aria-label={t.openLabel(c.title)}>{t.open}</Link>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="certificats" className="space-y-3">
        <h2 id="certificats" className="text-xl font-semibold">{t.issuedTitle}</h2>
        <form action="/admin/certifications" className="flex flex-wrap items-end gap-2">
          <label className="min-w-56 flex-1 text-sm font-medium">
            {t.search}
            <input name="q" defaultValue={q} maxLength={100} autoComplete="off" className="mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal" />
          </label>
          <Button type="submit">{t.searchSubmit}</Button>
        </form>
        {(issued?.items.length ?? 0) === 0 && <CardDescription>{t.noCertificate}</CardDescription>}
        <ul className="space-y-3">
          {issued?.items.map((c) => (
            <li key={c.serial}>
              <Card className="space-y-2">
                <h3 className="font-semibold break-words">{c.holderName}</h3>
                <p className="text-sm text-muted-foreground">
                  <Link href={`/verify/${c.serial}`} className="font-mono underline underline-offset-4">{c.serial}</Link>
                  {' · '}{c.certification.title} · {day(c.issuedAt)} · {t.status[c.status]}
                  {c.frameworkVersion && <> · <span className="font-mono">{c.frameworkVersion}</span></>}
                </p>
                {c.revokeReason && <p className="text-sm">{t.revokedFor(c.revokeReason)}</p>}
                {c.status !== 'revoked' && <RevokeCertificate serial={c.serial} />}
              </Card>
            </li>
          ))}
        </ul>
        <nav aria-label={t.pages} className="flex gap-4 text-sm">
          {page > 1 && <Link href={pageHref(page - 1)} className="underline underline-offset-4">{t.previous}</Link>}
          {issued?.hasMore && <Link href={pageHref(page + 1)} className="underline underline-offset-4">{t.next}</Link>}
        </nav>
      </section>
    </div>
  );
}
