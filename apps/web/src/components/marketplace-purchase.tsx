'use client';

import { signIn, useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { CourseSaleDto, RedirectDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';

/** Ce qui change entre un cours et un lab : le nom, la page, ce qui reste libre. */
const WORDING = {
  course: { noun: 'cours', page: 'cours', all: 'Vous avez accès à tout le cours.', free: 'La première leçon reste lisible.', freeNow: 'la première leçon est lisible dès maintenant', preview: 'La première leçon est en accès libre pour juger du contenu.' },
  quiz: { noun: 'pack d’exercices', page: 'quiz', all: 'Vous avez accès à toutes les questions et à leurs corrections.', free: 'La première question reste ouverte.', freeNow: 'la première question est ouverte dès maintenant', preview: 'La première question est en accès libre, corrigée et expliquée, pour juger du contenu.' },
  lab: { noun: 'lab', page: 'labs', all: 'Vous avez accès à ce lab : démarrez-le ci-dessous.', free: 'L’énoncé reste lisible.', freeNow: 'l’énoncé est lisible dès maintenant', preview: 'L’énoncé et ce qui sera vérifié sont en accès libre pour juger du contenu.' },
} as const;

/** Encadré d'achat d'un cours ou d'un lab de la marketplace, sur sa page. */
export function MarketplacePurchase({ sale, kind, slug, returned }: {
  sale: CourseSaleDto;
  kind: 'course' | 'lab' | 'quiz';
  slug: string;
  returned: 'ok' | 'annule' | null;
}) {
  const w = WORDING[kind];
  const { data: session } = useSession();
  const [waiver, setWaiver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const price = formatPrice(sale.priceCents, sale.currency);

  const buy = () =>
    startTransition(async () => {
      setError(null);
      try {
        const { url } = await apiRequest<RedirectDto>('POST', `/marketplace/products/${sale.productId}/checkout`, session?.accessToken, { withdrawalWaiver: true });
        window.location.href = url;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Achat impossible');
      }
    });

  let body: React.ReactNode;
  if (sale.hasAccess) {
    body = <p className="text-sm">{w.all}</p>;
  } else if (returned === 'ok') {
    body = <p role="status" className="text-sm">Paiement reçu : l’accès s’ouvre dès que Stripe le confirme, en général en quelques secondes. Rechargez la page.</p>;
  } else if (!sale.onSale) {
    body = <p className="text-sm">Ce {w.noun} n’est plus en vente. {w.free}</p>;
  } else if (!sale.paymentEnabled) {
    body = <p className="text-sm">Le paiement en ligne n’est pas encore ouvert : {w.freeNow}.</p>;
  } else if (sale.hasAccess === null) {
    body = (
      <Button onClick={() => signIn('keycloak', { callbackUrl: `/${w.page}/${encodeURIComponent(slug)}#achat` })}>
        Se connecter pour acheter ({price})
      </Button>
    );
  } else {
    body = (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); buy(); }}>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={waiver} onChange={(e) => setWaiver(e.target.checked)} required />
          <span>
            Je demande l’accès immédiat au {w.noun} et je reconnais perdre mon droit de rétractation de 14 jours dès que l’accès est ouvert
            (contenu numérique fourni sans support matériel).
          </span>
        </label>
        {returned === 'annule' && <p role="status" className="text-sm">Paiement annulé : rien n’a été débité.</p>}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <Button type="submit" disabled={pending || !waiver}>Acheter le {w.noun} ({price})</Button>
      </form>
    );
  }

  return (
    <Card id="achat" className="space-y-3">
      <div>
        <CardTitle>{{ course: 'Cours', lab: 'Lab', quiz: 'Pack d’exercices' }[kind]} de {sale.seller}, vendu sur la marketplace</CardTitle>
        <CardDescription>
          {price} TTC, paiement unique, accès sans limite de durée. {w.preview}
          Le paiement passe par Stripe : SysMaster ne voit jamais votre carte.
        </CardDescription>
      </div>
      {body}
    </Card>
  );
}
