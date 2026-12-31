import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { LabDetailDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Markdown } from '@/components/markdown';
import { MarketplacePurchase } from '@/components/marketplace-purchase';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { formatPrice } from '@/lib/billing';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { LabConsole } from './lab-console';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ achat?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).slug };
}

export default async function LabPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { achat } = await searchParams;
  const token = await serverAccessToken();
  let lab: LabDetailDto | null;
  try {
    lab = await apiGet<LabDetailDto>(`/labs/${encodeURIComponent(slug)}`, token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!lab) notFound();
  // Lab vendu sans accès : l'énoncé reste lisible, la machine attend l'achat.
  const { t: all, locale } = await getI18n();
  const t = all.labs;
  const locked = Boolean(lab.sale && lab.sale.hasAccess !== true);

  return (
    <article className="space-y-8">
      <header>
        <Link href="/labs" className="text-sm text-muted-foreground hover:text-foreground">← Labs</Link>
        <h1 className="mt-2 text-3xl font-bold">{lab.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{all.labCategory[lab.category]}</Badge>
          <Badge>{all.labels.difficulty[lab.difficulty]}</Badge>
          <Badge>{all.labels.minutes(lab.ttlMinutes)}</Badge>
          {lab.runtime === 'simulation' && <Badge>{t.simulatedMachine}</Badge>}
          {lab.runtime === 'container' && <Badge>{t.realMachine}</Badge>}
          {lab.sale?.onSale && <Badge>{t.marketplace(formatPrice(lab.sale.priceCents, lab.sale.currency, INTL_LOCALE[locale]))}</Badge>}
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <h2 className="mb-2 text-lg font-semibold">{t.situation}</h2>
          <Markdown>{lab.briefMd}</Markdown>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">{t.learn}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{lab.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
          <h2 className="mt-4 text-lg font-semibold">{t.checked}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{lab.checks.map((c) => <li key={c}>{c}</li>)}</ul>
        </Card>
      </div>

      {lab.examFor.length > 0 && (
        <p role="note" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          {t.examNotice}
          {lab.examFor.map((c, i) => (
            <span key={c.code}>{i > 0 && ', '}<Link href={`/certifications/${c.code}`} className="font-medium underline">{c.title}</Link></span>
          ))}
          {t.examNoticeTail}
        </p>
      )}

      {lab.sale && (
        <MarketplacePurchase sale={lab.sale} kind="lab" slug={lab.slug} returned={achat === 'ok' ? 'ok' : achat === 'annule' ? 'annule' : null} />
      )}

      {/* Un lab « container » n'est listé que si la plateforme peut lancer ses machines (labs.real). */}
      {locked ? null : lab.runtime === 'simulation' || lab.runtime === 'container' ? (
        <LabConsole slug={lab.slug} signedIn={Boolean(token)} real={lab.runtime === 'container'} ttlMinutes={lab.ttlMinutes} />
      ) : (
        <Card>{t.needsReal}</Card>
      )}
    </article>
  );
}
