'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { MarketplaceProductStatus, RedirectDto, SellerCourseDto, SellerEarningStatus, SellerStatusDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';
import { itemHref } from '@/lib/labels';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

const field = 'w-28 rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

/** Espace vendeur : conditions, mise en vente des cours, labs et exercices écrits, ventes, gains et coordonnées de versement. */
export function SellerPanel({ initial, author, returned }: { initial: SellerStatusDto; author: boolean; returned: 'retour' | 'relancer' | null }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.seller;
  const p = all.payouts;
  const intl = INTL_LOCALE[locale];
  const productLabel: Record<MarketplaceProductStatus, string> = t.productStatus;
  const earningLabel: Record<SellerEarningStatus, string> = t.earningStatus;
  const day = (iso: string) => new Date(iso).toLocaleDateString(intl);
  const money = (cents: number, currency?: string) => formatPrice(cents, currency, intl);
  const token = session?.accessToken;
  const [status, setStatus] = useState(initial);
  const [accepted, setAccepted] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const { program, seller } = status;

  const run = (fn: () => Promise<string | void>) =>
    startTransition(async () => {
      setMessage(null);
      try {
        const text = await fn();
        if (text) setMessage({ text, error: false });
      } catch (e) {
        setMessage({ text: e instanceof Error ? e.message : p.failed, error: true });
      }
    });
  const join = () => run(async () => setStatus(await apiRequest<SellerStatusDto>('POST', '/me/seller', token, { acceptTerms: true })));
  const priceOf = (c: SellerCourseDto) => prices[c.id] ?? (c.product ? (c.product.priceCents / 100).toString().replace('.', ',') : '');
  const save = (c: SellerCourseDto) =>
    run(async () => {
      const priceCents = Math.round(Number(priceOf(c).replace(',', '.')) * 100);
      setStatus(await apiRequest<SellerStatusDto>('POST', '/me/seller/listings', token, { [{ course: 'courseId', lab: 'labId', quiz: 'quizId' }[c.kind]]: c.id, priceCents }));
      return c.product?.status === 'published' ? t.priceSaved(c.title) : t.sentForReview(c.title);
    });
  const retire = (c: SellerCourseDto) =>
    run(async () => {
      if (!window.confirm(t.retireConfirm(c.title))) return;
      setStatus(await apiRequest<SellerStatusDto>('POST', `/me/seller/listings/${c.product!.id}/retire`, token));
      return t.retired(c.title);
    });
  const connect = () =>
    run(async () => {
      window.location.href = (await apiRequest<RedirectDto>('POST', '/me/seller/connect', token)).url;
    });

  const rules = (
    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
      {t.rules({
        minPrice: money(program.minPriceCents), maxPrice: money(program.maxPriceCents), sharePct: program.sellerSharePct,
        holdDays: program.holdDays, minPayout: money(program.minPayoutCents),
      }).map((rule) => <li key={rule}>{rule}</li>)}
    </ul>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {t.leadBefore} <Link href="/marketplace" className="link">{t.leadLink}</Link> {t.leadAfter}
        </p>
        {!program.paymentEnabled && (
          <p className="mt-2 text-sm font-medium">{t.paymentClosed}</p>
        )}
      </div>

      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{message.text}</p>}

      {!seller ? (
        <Card>
          <CardTitle>{t.terms}</CardTitle>
          {rules}
          {author ? (
            <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); join(); }}>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
                <span>{t.accept}</span>
              </label>
              <Button type="submit" disabled={pending || !accepted}>{t.join}</Button>
            </form>
          ) : (
            <p className="mt-4 text-sm">{t.authorsOnly}</p>
          )}
        </Card>
      ) : (
        <>
          {seller.status !== 'active' && (
            <p role="status" className="text-sm font-medium">
              {seller.status === 'suspended'
                ? t.suspended
                : t.closed}
            </p>
          )}

          <Card>
            <CardTitle>{p.results}</CardTitle>
            <CardDescription>{t.share(seller.sharePct)}</CardDescription>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-muted-foreground">{t.sales}</dt><dd className="text-lg font-semibold">{seller.sales}</dd></div>
              <div><dt className="text-muted-foreground">{p.pending}</dt><dd className="text-lg font-semibold">{money(seller.pendingCents)}</dd></div>
              <div><dt className="text-muted-foreground">{p.available}</dt><dd className="text-lg font-semibold">{money(seller.availableCents)}</dd></div>
              <div><dt className="text-muted-foreground">{p.paid}</dt><dd className="text-lg font-semibold">{money(seller.paidCents)}</dd></div>
            </dl>
          </Card>

          <section aria-labelledby="mes-cours" className="space-y-3">
            <h2 id="mes-cours" className="text-xl font-semibold">{t.myContent}</h2>
            {seller.items.length === 0 && (
              <CardDescription>
                {t.nothingBefore}<Link href="/editorial" className="link">{t.editorial}</Link>{t.nothingAfter}
              </CardDescription>
            )}
            {seller.items.map((c) => (
              <Card key={c.id} className="space-y-3">
                <div>
                  <CardTitle>
                    <Link href={itemHref(c)} className="hover:underline">{c.title}</Link>
                    <span className="ml-2 text-sm font-normal text-muted-foreground">{all.marketplace.kinds[c.kind]}</span>
                  </CardTitle>
                  <CardDescription>
                    {c.product ? t.productLine(productLabel[c.product.status], money(c.product.priceCents, c.product.currency), c.product.sales) : t.notOnSale}
                    {c.product?.reviewNote && t.reason(c.product.reviewNote)}
                  </CardDescription>
                </div>
                {seller.status === 'active' && (
                  <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save(c); }}>
                    <label className="text-sm font-medium">
                      {t.priceLabel(c.title)}
                      <input className={`${field} ml-2`} inputMode="decimal" value={priceOf(c)} required pattern="[0-9]+([,.][0-9]{1,2})?"
                        onChange={(e) => setPrices({ ...prices, [c.id]: e.target.value })} />
                    </label>
                    <Button type="submit" disabled={pending || !priceOf(c)}>
                      {!c.product || c.product.status === 'rejected' || c.product.status === 'retired' ? t.list : t.changePrice}
                    </Button>
                    {(c.product?.status === 'pending' || c.product?.status === 'published') && (
                      <Button type="button" variant="outline" onClick={() => retire(c)} disabled={pending}>{t.retire}</Button>
                    )}
                  </form>
                )}
              </Card>
            ))}
          </section>

          <Card>
            <CardTitle>{p.details}</CardTitle>
            <CardDescription>
              {seller.payoutsEnabled
                ? p.ready
                : seller.connected
                  ? p.incomplete
                  : t.noDetails}
            </CardDescription>
            {returned === 'relancer' && <p role="status" className="mt-2 text-sm">{p.expired}</p>}
            {returned === 'retour' && !seller.payoutsEnabled && <p role="status" className="mt-2 text-sm">{p.checking}</p>}
            <Button className="mt-3" variant="outline" onClick={connect} disabled={pending || !program.paymentEnabled || seller.status !== 'active'}>
              {seller.payoutsEnabled ? p.openStripe : seller.connected ? p.complete : p.enter}
            </Button>
          </Card>

          <section aria-labelledby="ventes" className="space-y-2">
            <h2 id="ventes" className="text-xl font-semibold">{t.sales}</h2>
            {seller.recentSales.length === 0 ? (
              <CardDescription>{t.noSale}</CardDescription>
            ) : (
              <table className="w-full text-left text-sm">
                <thead><tr><th scope="col" className="py-1">{p.date}</th><th scope="col">{t.item}</th><th scope="col">{t.pricePaid}</th><th scope="col">{t.yourShare}</th><th scope="col">{t.state}</th></tr></thead>
                <tbody>
                  {seller.recentSales.map((s, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-1">{day(s.date)}</td><td>{s.title}</td><td>{money(s.amountCents, s.currency)}</td>
                      <td>{money(s.sellerCents, s.currency)}</td>
                      <td>{s.refunded ? t.refunded : earningLabel[s.status]}{s.status === 'pending' && s.availableAt && t.availableOn(day(s.availableAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {seller.payouts.length > 0 && (
            <section aria-labelledby="versements" className="space-y-2">
              <h2 id="versements" className="text-xl font-semibold">{p.payouts}</h2>
              <ul className="space-y-1 text-sm">
                {seller.payouts.map((po, i) => <li key={i}>{day(po.createdAt)} · {money(po.amountCents, po.currency)} · {p.status[po.status]}</li>)}
              </ul>
            </section>
          )}

          <details className="text-sm">
            <summary className="cursor-pointer font-medium">{t.reminder}</summary>
            {rules}
          </details>
        </>
      )}
    </div>
  );
}
