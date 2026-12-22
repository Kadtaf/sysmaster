import type { Metadata } from 'next';
import Link from 'next/link';
import type { BillingCatalogDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { SalesContact } from '@/components/sales-contact';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { serverAccessToken } from '@/lib/session';
import { salesContact } from '@/lib/site-info';
import { getI18n } from '@/i18n/server';
import { BuyLicenceForm } from './buy-licence-form';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.org.buyTitle };
}

export default async function BuyLicencePage({ searchParams }: { searchParams: Promise<{ paiement?: string; type?: string }> }) {
  const { paiement, type } = await searchParams;
  let catalog: BillingCatalogDto | null;
  try {
    catalog = await apiGet<BillingCatalogDto>('/billing/plans');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!catalog) return <ApiUnavailable />;
  const signedIn = Boolean(await serverAccessToken());
  const { t: all } = await getI18n();
  const t = all.org;
  const contact = <SalesContact email={salesContact()} subject={all.salesContact.subject} missing={all.salesContact.missing} />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/tarifs" className="text-sm text-muted-foreground hover:text-foreground">← {t.pricingBack}</Link>
        <h1 className="mt-2 text-3xl font-bold">{t.buyHeading}</h1>
        <p className="mt-2 text-muted-foreground">
          {t.buyLead}
        </p>
      </div>
      {paiement === 'annule' && <p role="status" className="rounded-md border p-3 text-sm">{t.cancelled}</p>}
      {catalog.seatOffers.length === 0 ? (
        <Card>
          <CardTitle>{t.quoteOnly}</CardTitle>
          <CardDescription>
            {t.quoteLead} {contact}.
          </CardDescription>
        </Card>
      ) : (
        <BuyLicenceForm offers={catalog.seatOffers} max={catalog.onlineSeatMax} signedIn={signedIn} initialKind={type} />
      )}
      <p className="text-sm text-muted-foreground">
        {t.bigOrders(catalog.onlineSeatMax)} {contact}.
      </p>
    </div>
  );
}
