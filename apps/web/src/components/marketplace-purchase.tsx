'use client';

import { signIn, useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { CourseSaleDto, RedirectDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

/** Page de chaque nature d'article (les textes, eux, sont dans les messages : t.purchase.wording). */
const PAGE = { course: 'cours', quiz: 'quiz', lab: 'labs' } as const;

/** Encadré d'achat d'un cours ou d'un lab de la marketplace, sur sa page. */
export function MarketplacePurchase({ sale, kind, slug, returned }: {
  sale: CourseSaleDto;
  kind: 'course' | 'lab' | 'quiz';
  slug: string;
  returned: 'ok' | 'annule' | null;
}) {
  const { t: all, locale } = useI18n();
  const t = all.purchase;
  const w = t.wording[kind];
  const { data: session } = useSession();
  const [waiver, setWaiver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const price = formatPrice(sale.priceCents, sale.currency, INTL_LOCALE[locale]);

  const buy = () =>
    startTransition(async () => {
      setError(null);
      try {
        const { url } = await apiRequest<RedirectDto>('POST', `/marketplace/products/${sale.productId}/checkout`, session?.accessToken, { withdrawalWaiver: true });
        window.location.href = url;
      } catch (e) {
        setError(e instanceof Error ? e.message : t.failed);
      }
    });

  let body: React.ReactNode;
  if (sale.hasAccess) {
    body = <p className="text-sm">{w.all}</p>;
  } else if (returned === 'ok') {
    body = <p role="status" className="text-sm">{t.paidOk}</p>;
  } else if (!sale.onSale) {
    body = <p className="text-sm">{w.notOnSale} {w.free}</p>;
  } else if (!sale.paymentEnabled) {
    body = <p className="text-sm">{t.paymentClosed(w.freeNow)}</p>;
  } else if (sale.hasAccess === null) {
    body = (
      <Button onClick={() => signIn('keycloak', { callbackUrl: `/${PAGE[kind]}/${encodeURIComponent(slug)}#achat` })}>
        {t.signInToBuy(price)}
      </Button>
    );
  } else {
    body = (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); buy(); }}>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={waiver} onChange={(e) => setWaiver(e.target.checked)} required />
          <span>
            {w.waiver}
            {t.waiverTail}
          </span>
        </label>
        {returned === 'annule' && <p role="status" className="text-sm">{t.cancelled}</p>}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <Button type="submit" disabled={pending || !waiver}>{w.buy(price)}</Button>
      </form>
    );
  }

  return (
    <Card id="achat" className="space-y-3">
      <div>
        <CardTitle>{t.heading(w.title, sale.seller)}</CardTitle>
        <CardDescription>
          {t.terms(price)} {w.preview} {t.stripe}
        </CardDescription>
      </div>
      {body}
    </Card>
  );
}
