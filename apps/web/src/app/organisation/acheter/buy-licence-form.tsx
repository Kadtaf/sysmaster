'use client';

import { signIn, useSession } from 'next-auth/react';
import { useId, useState } from 'react';
import type { RedirectDto, SeatOfferDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { ApiError, apiPost } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

const field = 'mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-ring';

export function BuyLicenceForm({ offers, max, signedIn, initialKind }: { offers: SeatOfferDto[]; max: number; signedIn: boolean; initialKind?: string }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.org;
  const money = (cents: number, currency?: string) => formatPrice(cents, currency, INTL_LOCALE[locale]);
  const [kind, setKind] = useState(offers.find((o) => o.kind === initialKind)?.kind ?? offers[0]!.kind);
  const [name, setName] = useState('');
  const [seats, setSeats] = useState('10');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const totalId = useId();
  const offer = offers.find((o) => o.kind === kind)!;
  const n = Math.min(max, Math.max(1, Math.floor(Number(seats) || 0)));

  if (!signedIn) {
    return (
      <Card className="space-y-3">
        <p className="text-sm">{t.signInManager}</p>
        <Button onClick={() => signIn('keycloak', { callbackUrl: '/organisation/acheter' })}>{t.signInToBuy}</Button>
      </Card>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const { url } = await apiPost<RedirectDto>('/organizations/purchase', session?.accessToken, { kind, name: name.trim(), seats: n });
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.paymentUnavailable);
      setPending(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit} className="grid gap-4" aria-describedby={totalId}>
        <label className="text-sm font-medium">
          {t.structureType}
          <select value={kind} onChange={(e) => setKind(e.target.value as SeatOfferDto['kind'])} className={field}>
            {offers.map((o) => (
              <option key={o.kind} value={o.kind}>{t.offerOption(t.kinds[o.kind] ?? o.kind, money(o.unitPriceCents, o.currency))}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          {t.orgName}
          <input value={name} onChange={(e) => setName(e.target.value)} className={field} required minLength={2} maxLength={120} autoComplete="organization" />
        </label>
        <label className="text-sm font-medium">
          {t.seatCount(max)}
          <input type="number" min={1} max={max} value={seats} onChange={(e) => setSeats(e.target.value)} className={`${field} w-32`} required />
        </label>
        <p id={totalId} className="text-lg font-semibold" aria-live="polite">
          {t.total(money(n * offer.unitPriceCents, offer.currency))}
        </p>
        <div>
          <Button type="submit" disabled={pending}>{pending ? t.opening : t.payStripe}</Button>
        </div>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <p className="text-xs text-muted-foreground">
          {t.buyNote}
        </p>
      </form>
    </Card>
  );
}
