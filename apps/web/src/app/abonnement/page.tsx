import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import type { BillingCatalogDto, BillingStatusDto, PlanUsageDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { INTL_LOCALE, type Locale } from '@/i18n/config';
import type { Messages } from '@/i18n/messages';
import { getI18n } from '@/i18n/server';
import { formatPrice } from '@/lib/billing';
import { ManageButton } from './manage-button';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.subscription.title };
}

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/abonnement');
  const { paiement } = await searchParams;

  let status: BillingStatusDto | null;
  let catalog: BillingCatalogDto | null;
  try {
    [status, catalog] = await Promise.all([apiGet<BillingStatusDto>('/me/billing', session.accessToken), apiGet<BillingCatalogDto>('/billing/plans')]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!status) redirect('/connexion?callbackUrl=/abonnement');
  const { t: all, locale } = await getI18n();
  const t = all.subscription;
  const intl = INTL_LOCALE[locale];
  const day = (iso: string) => new Date(iso).toLocaleDateString(intl, { dateStyle: 'long' });
  const planName = (code: string) => catalog?.plans.find((p) => p.code === code)?.name ?? code;
  const sub = status.subscription;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>

      {paiement === 'ok' && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-100">
          {t.thanks}
        </p>
      )}

      <Card>
        <div className="flex items-center gap-3">
          <CardTitle>{t.plan(planName(status.plan))}</CardTitle>
          {sub && <Badge>{t.status[sub.status] ?? sub.status}</Badge>}
        </div>
        {sub && sub.currentPeriodEnd && sub.status !== 'canceled' && (
          <CardDescription className="mt-2">
            {sub.status === 'trialing'
              ? t.trial(day(sub.currentPeriodEnd), sub.cancelAtPeriodEnd)
              : sub.cancelAtPeriodEnd
              ? t.cancelling(planName(sub.plan), day(sub.currentPeriodEnd))
              : t.renewal(day(sub.currentPeriodEnd))}
          </CardDescription>
        )}
        {status.licence && (
          <CardDescription className="mt-2">
            {t.licence(planName(status.licence.plan), status.licence.organization)}
            {status.licence.endsAt && t.licenceUntil(day(status.licence.endsAt))}.{' '}
            <Link href="/organisation" className="link">{t.myOrgs}</Link>
            {sub && sub.status !== 'canceled' && t.licenceDouble}
          </CardDescription>
        )}
        {!sub && !status.licence && <CardDescription className="mt-2">{t.free}</CardDescription>}
        <div className="mt-4 flex flex-wrap gap-3">
          {status.canManage && <ManageButton />}
          {status.plan === 'free' && (
            <Link href="/tarifs" className={buttonVariants()}>
              {status.trialDays > 0 ? t.tryPlan(status.trialDays) : t.seePlans}
            </Link>
          )}
        </div>
        {!status.enabled && <p className="mt-3 text-sm text-muted-foreground">{t.closed}</p>}
      </Card>

      {status.usage && <UsageCard usage={status.usage} t={all} locale={locale} />}

      {status.invoices.length > 0 && (
        <Card>
          <CardTitle>{t.invoices}</CardTitle>
          <table className="mt-3 w-full text-left text-sm">
            <tbody>
              {status.invoices.map((i) => (
                <tr key={`${i.issuedAt}-${i.amountCents}`} className="border-t">
                  <td className="py-2 pr-4">{day(i.issuedAt)}</td>
                  <td className="py-2 pr-4">{formatPrice(i.amountCents, i.currency, intl)}</td>
                  <td className="py-2 pr-4 text-muted-foreground">{t.invoiceStatus[i.status] ?? i.status}</td>
                  <td className="py-2">
                    {i.url && <a href={i.url} className="link" target="_blank" rel="noopener noreferrer">{t.view}</a>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

/** Consommation du mois face aux plafonds de l'offre. */
function UsageCard({ usage, t: all, locale }: { usage: PlanUsageDto; t: Messages; locale: Locale }) {
  const t = all.subscription;
  const rows = [
    { label: t.aiDiagnostics, used: usage.aiDiagnostics.used, limit: usage.aiDiagnostics.limit, unit: '' },
    { label: t.labs, used: usage.labHours.used, limit: usage.labHours.limit, unit: ' h' },
  ];
  const fmt = (n: number) => n.toLocaleString(INTL_LOCALE[locale], { maximumFractionDigits: 1 });
  return (
    <Card>
      <CardTitle>{t.thisMonth}</CardTitle>
      <CardDescription className="mt-1">{t.resetNote}</CardDescription>
      <dl className="mt-4 space-y-4 text-sm">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="flex justify-between gap-4">
              <dt>{r.label}</dt>
              <dd className="font-medium">
                {r.limit === null ? t.unlimited(`${fmt(r.used)}${r.unit}`) : t.usedOf(`${fmt(Math.min(r.used, r.limit))}${r.unit}`, `${fmt(r.limit)}${r.unit}`)}
              </dd>
            </div>
            {r.limit !== null && r.limit > 0 && (
              <progress className="mt-1 h-2 w-full accent-primary" max={r.limit} value={Math.min(r.used, r.limit)} aria-label={r.label} />
            )}
          </div>
        ))}
        <div className="flex justify-between gap-4">
          <dt>{t.labCategories}</dt>
          <dd className="font-medium">
            {usage.labCategories
              ? usage.labCategories.map((c) => (all.labCategory as Record<string, string>)[c] ?? c).join(', ')
              : t.all}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
