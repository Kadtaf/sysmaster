import type { Metadata } from 'next';
import Link from 'next/link';
import type { BillingCatalogDto, BillingPlanDto } from '@sysmaster/contracts';
import { Check } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { formatPrice } from '@/lib/billing';
import { CheckoutButton } from './checkout-button';
import { SalesContact } from '@/components/sales-contact';
import { salesContact } from '@/lib/site-info';
import { buttonVariants } from '@/components/ui/button';
import { INTL_LOCALE } from '@/i18n/config';
import type { Messages } from '@/i18n/messages';
import { getI18n } from '@/i18n/server';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pricing.title };
}

/** Ce que chaque offre apporte, en clair (les droits techniques sont dans billing.plans.features). */
function highlights(p: BillingPlanDto, t: Messages): string[] {
  const h = t.pricing.highlights;
  const f = p.features;
  const out: string[] = [];
  out.push(p.aiQuestionsPerDay === null ? h.aiUnlimited : h.aiPerDay(p.aiQuestionsPerDay));
  const diag = f['ai.diagnostics_per_month'];
  if (diag !== undefined) out.push(diag === 'unlimited' ? h.diagUnlimited : h.diagPerMonth(diag as number | string));
  const hours = f['labs.hours_per_month'];
  if (typeof hours === 'number') out.push(h.labHours(hours));
  const cats = f['labs.categories'];
  if (Array.isArray(cats)) out.push(h.labCategories(cats.map((c) => (t.labCategory as Record<string, string>)[c as string] ?? c).join(', ')));
  else if (cats === 'all') out.push(h.allLabs);
  if (p.certificationDiscountPct > 0) out.push(h.certDiscount(p.certificationDiscountPct));
  if (typeof f['probe.devices'] === 'number') out.push(h.probe(f['probe.devices']));
  if (f.sso) out.push(h.sso);
  if (f.cohorts) out.push(h.cohorts);
  if (f.lti) out.push(h.lti);
  return out;
}

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const { paiement } = await searchParams;
  const { locale, t } = await getI18n();
  const price = (cents: number, currency: string) => formatPrice(cents, currency, INTL_LOCALE[locale]);
  let catalog: BillingCatalogDto | null;
  try {
    catalog = await apiGet<BillingCatalogDto>('/billing/plans');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!catalog) return <ApiUnavailable />;
  const self = catalog.plans.filter((p) => p.priceCents !== null && !p.perSeat);
  const licences = catalog.plans.filter((p) => p.priceCents === null || p.perSeat);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{t.pricing.title}</h1>
        <p className="text-muted-foreground">
          {t.pricing.intro} <Link href="/abonnement" className="link">{t.pricing.mySubscription}</Link>.
        </p>
      </div>

      {paiement === 'annule' && (
        <p role="status" className="rounded-md border p-3 text-sm">{t.pricing.cancelled}</p>
      )}
      {!catalog.enabled && (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {t.pricing.comingSoon}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {self.map((p) => (
          <Card key={p.code} className="flex flex-col">
            <div className="flex items-center justify-between">
              <CardTitle>{p.name}</CardTitle>
              {p.code === 'pro' && <Badge>{t.pricing.mostComplete}</Badge>}
            </div>
            <p className="mt-3 text-3xl font-bold">
              {p.priceCents === 0 ? t.pricing.free : price(p.priceCents!, p.currency)}
              {p.priceCents ? <span className="text-base font-normal text-muted-foreground"> / {p.interval === 'year' ? t.pricing.perYear : t.pricing.perMonth} {t.pricing.taxIncluded}</span> : null}
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {highlights(p, t).map((h) => (
                <li key={h} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{h}</li>
              ))}
            </ul>
            <div className="mt-6">
              {p.priceCents === 0 ? (
                <CardDescription>{t.pricing.includedWithAccount}</CardDescription>
              ) : p.purchasable ? (
                <>
                  {catalog.trialDays > 0 && (
                    <CardDescription className="mb-2">
                      {t.pricing.trial(catalog.trialDays)}
                    </CardDescription>
                  )}
                  <CheckoutButton plan={p.code} label={catalog.trialDays > 0 ? t.pricing.tryPlan(p.name) : t.pricing.choosePlan(p.name)} />
                </>
              ) : (
                <CardDescription>{t.pricing.soon}</CardDescription>
              )}
            </div>
          </Card>
        ))}
      </div>

      {licences.length > 0 && (
        <Card>
          <CardTitle>{t.pricing.licencesTitle}</CardTitle>
          <CardDescription>
            {t.pricing.licencesText}
            {catalog.seatOffers.length > 0 ? t.pricing.licencesOnline(catalog.onlineSeatMax) : t.pricing.licencesQuote}
          </CardDescription>
          <ul className="mt-4 grid gap-3 text-sm md:grid-cols-2">
            {licences.map((p) => {
              const offer = catalog.seatOffers.find((o) => o.plan === p.code);
              return (
                <li key={p.code}>
                  <span className="font-medium">{p.name}</span>
                  {offer && <span> · {price(offer.unitPriceCents, offer.currency)} {t.pricing.perSeatPerYear}</span>}
                  <span className="text-muted-foreground"> : {highlights(p, t).slice(1).join(', ') || t.pricing.custom}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {catalog.seatOffers.length > 0 && (
              <Link href="/organisation/acheter" className={buttonVariants()}>{t.pricing.buySeats}</Link>
            )}
            <p className="text-sm">
              {t.pricing.quote(catalog.onlineSeatMax)} <SalesContact email={salesContact()} subject={t.salesContact.subject} missing={t.salesContact.missing} />
            </p>
          </div>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        {t.pricing.stripeNote}
      </p>
    </div>
  );
}
