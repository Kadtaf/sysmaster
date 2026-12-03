'use client';

import { signIn, useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { CourseSaleDto, RedirectDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';

/** Encadré d'achat d'un cours de la marketplace, sur la page du cours. */
export function CoursePurchase({ sale, courseSlug, returned }: { sale: CourseSaleDto; courseSlug: string; returned: 'ok' | 'annule' | null }) {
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
    body = <p className="text-sm">Vous avez accès à tout le cours.</p>;
  } else if (returned === 'ok') {
    body = <p role="status" className="text-sm">Paiement reçu : l’accès s’ouvre dès que Stripe le confirme, en général en quelques secondes. Rechargez la page.</p>;
  } else if (!sale.onSale) {
    body = <p className="text-sm">Ce cours n’est plus en vente. La première leçon reste lisible.</p>;
  } else if (!sale.paymentEnabled) {
    body = <p className="text-sm">Le paiement en ligne n’est pas encore ouvert : la première leçon est lisible dès maintenant.</p>;
  } else if (sale.hasAccess === null) {
    body = (
      <Button onClick={() => signIn('keycloak', { callbackUrl: `/cours/${encodeURIComponent(courseSlug)}#achat` })}>
        Se connecter pour acheter ({price})
      </Button>
    );
  } else {
    body = (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); buy(); }}>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={waiver} onChange={(e) => setWaiver(e.target.checked)} required />
          <span>
            Je demande l’accès immédiat au cours et je reconnais perdre mon droit de rétractation de 14 jours dès que l’accès est ouvert
            (contenu numérique fourni sans support matériel).
          </span>
        </label>
        {returned === 'annule' && <p role="status" className="text-sm">Paiement annulé : rien n’a été débité.</p>}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <Button type="submit" disabled={pending || !waiver}>Acheter le cours ({price})</Button>
      </form>
    );
  }

  return (
    <Card id="achat" className="space-y-3">
      <div>
        <CardTitle>Cours de {sale.seller}, vendu sur la marketplace</CardTitle>
        <CardDescription>
          {price} TTC, paiement unique, accès sans limite de durée. La première leçon est en accès libre pour juger du contenu.
          Le paiement passe par Stripe : SysMaster ne voit jamais votre carte.
        </CardDescription>
      </div>
      {body}
    </Card>
  );
}
