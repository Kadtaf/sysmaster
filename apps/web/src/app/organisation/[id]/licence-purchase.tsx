'use client';

import { useSession } from 'next-auth/react';
import { useState } from 'react';
import type { LicenceOfferDto, RedirectDto } from '@sysmaster/contracts';
import { SalesContact } from '@/components/sales-contact';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { ApiError, apiPost } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

const field = 'mt-1 w-28 rounded-md border bg-card p-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-ring';

/** Renouveler la licence ou ajouter des sièges, payé par Stripe (gestionnaires). */
export function LicencePurchase({ orgId, offer, endsAt, salesEmail }: { orgId: string; offer: LicenceOfferDto; endsAt: string | null; salesEmail: string | null }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.org;
  const intl = INTL_LOCALE[locale];
  const longDate = (iso: string) => new Date(iso).toLocaleDateString(intl, { dateStyle: 'long' });
  const money = (cents: number, currency?: string) => formatPrice(cents, currency, intl);
  const [renewSeats, setRenewSeats] = useState(String(offer.renew.minSeats));
  const [addSeats, setAddSeats] = useState('1');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!offer.purchasable || offer.unitPriceCents === null) {
    return (
      <Card>
        <CardTitle>{t.licence}</CardTitle>
        <CardDescription>{t.contactUs} <SalesContact email={salesEmail} subject={t.contactSubject} missing={all.salesContact.missing} />.</CardDescription>
      </Card>
    );
  }

  const clamp = (v: string, min: number) => Math.min(offer.maxSeats, Math.max(min, Math.floor(Number(v) || 0)));
  const nRenew = clamp(renewSeats, offer.renew.minSeats);
  const nAdd = clamp(addSeats, 1);

  const pay = async (body: { action: 'renew' | 'add_seats'; seats: number }) => {
    setPending(true);
    setError(null);
    try {
      const { url } = await apiPost<RedirectDto>(`/organizations/${orgId}/purchase`, session?.accessToken, body);
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.paymentUnavailable);
      setPending(false);
    }
  };

  return (
    <Card className="space-y-5">
      <div>
        <CardTitle>{t.licence}</CardTitle>
        <CardDescription>
          {t.unitPrice(money(offer.unitPriceCents, offer.currency))}{' '}
          {t.beyond(offer.maxSeats)} <SalesContact email={salesEmail} subject={t.quoteSubject} missing={all.salesContact.missing} />.
        </CardDescription>
      </div>

      {offer.addSeats && endsAt && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void pay({ action: 'add_seats', seats: nAdd }); }}>
          <label className="text-sm font-medium">
            {t.addUntil(longDate(endsAt))}
            <input type="number" min={1} max={offer.maxSeats} value={addSeats} onChange={(e) => setAddSeats(e.target.value)} className={`${field} block`} />
          </label>
          <p className="text-sm" aria-live="polite">
            {t.prorata(money(nAdd * offer.addSeats.pricePerSeatCents, offer.currency), offer.addSeats.remainingDays)}
          </p>
          <Button type="submit" variant="outline" disabled={pending}>{t.addPay}</Button>
        </form>
      )}

      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void pay({ action: 'renew', seats: nRenew }); }}>
        <label className="text-sm font-medium">
          {t.renewUntil(longDate(offer.renew.newEndsAt))}
          <input type="number" min={offer.renew.minSeats} max={offer.maxSeats} value={renewSeats} onChange={(e) => setRenewSeats(e.target.value)} className={`${field} block`} />
        </label>
        <p className="text-sm" aria-live="polite">{t.renewPrice(money(nRenew * offer.unitPriceCents, offer.currency), nRenew)}</p>
        <Button type="submit" variant="outline" disabled={pending}>{t.renewPay}</Button>
      </form>
      {offer.renew.minSeats > 1 && (
        <p className="text-xs text-muted-foreground">{t.minSeats(offer.renew.minSeats)}</p>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </Card>
  );
}
