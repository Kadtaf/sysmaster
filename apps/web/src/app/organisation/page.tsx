import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { JoinableOrganizationDto, OrganizationSummaryDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { JoinOrganisation } from './join-organisation';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.org.title };
}

export default async function OrganisationsPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const { paiement } = await searchParams;
  const token = await serverAccessToken();
  if (!token) redirect('/connexion?callbackUrl=/organisation');
  let orgs: OrganizationSummaryDto[] | null;
  let joinable: JoinableOrganizationDto[] | null;
  try {
    [orgs, joinable] = await Promise.all([
      apiGet<OrganizationSummaryDto[]>('/organizations/mine', token),
      apiGet<JoinableOrganizationDto[]>('/organizations/joinable', token),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!orgs) redirect('/connexion?callbackUrl=/organisation');
  const { t: all, locale } = await getI18n();
  const t = all.org;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 text-muted-foreground">
          {t.lead}
        </p>
      </div>
      {paiement === 'ok' && (
        <p role="status" className="rounded-md border p-3 text-sm">
          {t.paidOk}
        </p>
      )}
      {joinable && joinable.length > 0 && <JoinOrganisation orgs={joinable} />}
      {orgs.length === 0 ? (
        <Card>
          <CardTitle>{t.none}</CardTitle>
          <CardDescription>
            {t.noneLeadBefore} <Link href="/tarifs" className="link">{t.pricing}</Link>{t.noneLeadAfter}
          </CardDescription>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {orgs.map((o) => (
            <li key={o.id}>
              <Link href={`/organisation/${o.id}`} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Card className="h-full transition-colors hover:bg-muted/50">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{o.name}</CardTitle>
                    <Badge>{t.kinds[o.kind]}</Badge>
                  </div>
                  <CardDescription>
                    {t.roles[o.role]} · {t.licenceStates[o.licence.state]}
                    {o.licence.endsAt && o.licence.state === 'active' && t.until(new Date(o.licence.endsAt).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'long' }))}
                  </CardDescription>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
