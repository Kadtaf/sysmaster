import type { Metadata } from 'next';
import Link from 'next/link';
import type { MarketplaceItemDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { formatPrice } from '@/lib/billing';
import { difficultyLabel, itemHref, itemKindLabel, topicLabel } from '@/lib/labels';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Marketplace',
  description: 'Cours, labs et exercices écrits par des auteurs de la communauté, relus avant publication, vendus à l’unité.',
};

export default async function MarketplacePage() {
  let items: MarketplaceItemDto[] | null;
  try {
    items = await apiGet<MarketplaceItemDto[]>('/marketplace');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Marketplace</h1>
        <p className="mt-2 max-w-3xl text-muted-foreground">
          Des cours, des labs et des packs d’exercices écrits par des auteurs de la communauté, relus par l’équipe avant publication, vendus à l’unité et en
          dehors des abonnements. La première leçon de chaque cours, l’énoncé de chaque lab et la première question de chaque pack sont en accès libre. Vous écrivez des
          cours, des labs ou des exercices ? <Link href="/vendre" className="link">Vendez les vôtres</Link>.
        </p>
      </div>
      {!items?.length ? (
        <CardDescription>Rien en vente pour l’instant.</CardDescription>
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
                  <Badge>{itemKindLabel[i.kind]}</Badge>
                  <Badge>{topicLabel(i.topic)}</Badge>
                  <Badge>{difficultyLabel[i.difficulty]}</Badge>
                  {i.lessons !== null && <Badge>{i.lessons} leçon{i.lessons > 1 ? 's' : ''}</Badge>}
                  {i.ttlMinutes !== null && <Badge>{i.ttlMinutes} min</Badge>}
                  {i.questions !== null && <Badge>{i.questions} question{i.questions > 1 ? 's' : ''}</Badge>}
                </div>
                <p className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">par {i.seller}</span>
                  <span className="text-base font-semibold">{formatPrice(i.priceCents, i.currency)}</span>
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
