import type { Metadata } from 'next';
import Link from 'next/link';
import type { MarketplaceItemDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { formatPrice } from '@/lib/billing';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { itemHref } from '@/lib/labels';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.marketplace.title, description: t.marketplace.description };
}

export default async function MarketplacePage() {
  let items: MarketplaceItemDto[] | null;
  try {
    items = await apiGet<MarketplaceItemDto[]>('/marketplace');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const { t: all, locale } = await getI18n();
  const t = all.marketplace;
  const topic = (key: string) => (all.labels.platform as Record<string, string>)[key] ?? (all.labCategory as Record<string, string>)[key] ?? key;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-3xl text-muted-foreground">
          {t.lead} <Link href="/vendre" className="link">{t.sellYours}</Link>.
        </p>
      </div>
      {!items?.length ? (
        <CardDescription>{t.empty}</CardDescription>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <li key={i.productId}>
              <Card className="flex h-full flex-col gap-3">
                <div className="flex-1 space-y-1">
                  <CardTitle>
                    <Link href={itemHref(i)} className="hover:underline">{i.title}</Link>
                  </CardTitle>
                  <CardDescription>{i.summary}</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge>{t.kinds[i.kind]}</Badge>
                  <Badge>{topic(i.topic)}</Badge>
                  <Badge>{all.labels.difficulty[i.difficulty]}</Badge>
                  {i.lessons !== null && <Badge>{t.lessons(i.lessons)}</Badge>}
                  {i.ttlMinutes !== null && <Badge>{all.labels.minutes(i.ttlMinutes)}</Badge>}
                  {i.questions !== null && <Badge>{t.questions(i.questions)}</Badge>}
                </div>
                <p className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t.by(i.seller)}</span>
                  <span className="text-base font-semibold">{formatPrice(i.priceCents, i.currency, INTL_LOCALE[locale])}</span>
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
