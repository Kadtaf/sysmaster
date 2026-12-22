import type { Metadata } from 'next';
import Link from 'next/link';
import type { LabSummaryDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { formatPrice } from '@/lib/billing';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Labs' };

export default async function LabsPage() {
  let labs: LabSummaryDto[] | null;
  try {
    labs = await apiGet<LabSummaryDto[]>('/labs');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const { t: all, locale } = await getI18n();
  const t = all.labs;
  // L'API ne liste les labs « container » que si leurs machines peuvent être lancées.
  const playable = (l: LabSummaryDto) => l.runtime === 'simulation' || l.runtime === 'container';
  const ready = (labs ?? []).filter(playable);
  const soon = (labs ?? []).filter((l) => !playable(l));

  return (
    <>
      <h1 className="text-3xl font-bold">{t.heading}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        {t.lead}
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {ready.map((l) => (
          <Link key={l.slug} href={`/labs/${l.slug}`} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="h-full transition-colors hover:bg-muted/50">
              <div className="flex flex-wrap gap-2">
                <Badge>{all.labCategory[l.category]}</Badge>
                <Badge>{all.labels.difficulty[l.difficulty]}</Badge>
                {l.runtime === 'container' && <Badge>{t.realMachine}</Badge>}
                {l.priceCents != null && <Badge>{t.marketplace(formatPrice(l.priceCents, 'EUR', INTL_LOCALE[locale]))}</Badge>}
              </div>
              <CardTitle className="mt-3">{l.title}</CardTitle>
              <CardDescription>{l.objectives[0]}</CardDescription>
            </Card>
          </Link>
        ))}
      </div>
      {soon.length > 0 && (
        <section className="mt-10" aria-labelledby="bientot">
          <h2 id="bientot" className="text-lg font-semibold">{t.soon}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.soonLead}</p>
          <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
            {soon.map((l) => (
              <li key={l.slug}>{l.title} · {all.labCategory[l.category]}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
