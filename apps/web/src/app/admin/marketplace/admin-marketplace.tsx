'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { AdminProductDto, AdminSellerDto, MarketplaceProgramDto, SalesReportRowDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';
import { INTL_LOCALE } from '@/i18n/config';
import { useI18n } from '@/i18n/client';
import { itemHref } from '@/lib/labels';

const field = 'rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';
const euros = (cents: number) => (cents / 100).toFixed(2);

/** Validation des mises en vente, vendeurs et versements, déclaration annuelle des ventes. Chaque action est journalisée. */
export function AdminMarketplace({ products: p0, sellers: s0, program }: { products: AdminProductDto[]; sellers: AdminSellerDto[]; program: MarketplaceProgramDto }) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const { t: all, locale } = useI18n();
  const a0 = all.admin;
  const t = a0.marketplace;
  const price = (cents: number, currency?: string) => formatPrice(cents, currency, INTL_LOCALE[locale]);
  const [products, setProducts] = useState(p0);
  const [sellers, setSellers] = useState(s0);
  const [shares, setShares] = useState<Record<string, string>>({});
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [report, setReport] = useState<SalesReportRowDto[] | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const refresh = async () => {
    const [p, s] = await Promise.all([
      apiRequest<AdminProductDto[]>('GET', '/admin/marketplace/products', token),
      apiRequest<AdminSellerDto[]>('GET', '/admin/marketplace/sellers', token),
    ]);
    setProducts(p);
    setSellers(s);
  };
  const run = (fn: () => Promise<string | void>) =>
    startTransition(async () => {
      setMessage(null);
      try {
        const text = await fn();
        if (text) setMessage({ text, error: false });
      } catch (e) {
        setMessage({ text: e instanceof Error ? e.message : a0.actionFailed, error: true });
      }
    });

  const review = (p: AdminProductDto, decision: 'publish' | 'reject' | 'retire') =>
    run(async () => {
      let note: string | undefined;
      if (decision !== 'publish') {
        note = window.prompt(decision === 'reject' ? t.rejectReason : t.retireReason) ?? '';
        if (note.trim().length < 3) return;
      }
      await apiRequest('POST', `/admin/marketplace/products/${p.id}/review`, token, { decision, note });
      await refresh();
      return { publish: t.published(p.title), reject: t.rejected(p.title), retire: t.retired(p.title) }[decision];
    });
  const gift = (p: AdminProductDto) =>
    run(async () => {
      const email = window.prompt(t.giftEmail(p.title));
      if (!email) return;
      await apiRequest('POST', `/admin/marketplace/products/${p.id}/gifts`, token, { email });
      return t.gifted(p.title);
    });
  const updateSeller = (s: AdminSellerDto, patch: { status?: 'active' | 'suspended'; sharePct?: number }) =>
    run(async () => {
      await apiRequest('PATCH', `/admin/marketplace/sellers/${s.userId}`, token, patch);
      await refresh();
      return patch.status ? a0.accountToggled(s.name, patch.status === 'active') : t.shareSet(s.name, patch.sharePct ?? 0);
    });
  const pay = (s: AdminSellerDto) =>
    run(async () => {
      if (!window.confirm(a0.payConfirm(price(s.availableCents), s.name))) return;
      const { amountCents } = await apiRequest<{ amountCents: number }>('POST', `/admin/marketplace/sellers/${s.userId}/payouts`, token);
      await refresh();
      return a0.paidTo(price(amountCents), s.name);
    });
  const loadReport = () => run(async () => setReport(await apiRequest<SalesReportRowDto[]>('GET', `/admin/marketplace/sales-report?year=${year}`, token)));
  const csv = (rows: SalesReportRowDto[]) => {
    const head = t.csvHead;
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [cell(r.name), cell(r.email), r.sales, ...r.quarterCents.map(euros), euros(r.feesCents), euros(r.paidOutCents)].join(';'));
    return URL.createObjectURL(new Blob([`\uFEFF${[head, ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' }));
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead(program.sellerSharePct, program.holdDays, price(program.minPayoutCents))}</p>
        {!program.paymentEnabled && <p className="mt-2 text-sm font-medium">{t.closed}</p>}
      </div>

      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{message.text}</p>}

      <section aria-labelledby="mises-en-vente" className="space-y-3">
        <h2 id="mises-en-vente" className="text-xl font-semibold">{t.products(products.length)}</h2>
        {products.length === 0 && <CardDescription>{t.noProducts}</CardDescription>}
        {products.map((p) => (
          <Card key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 space-y-1">
              <CardTitle><Link href={itemHref(p)} className="hover:underline">{p.title}</Link>
                <span className="ml-2 text-sm font-normal text-muted-foreground">{all.marketplace.kinds[p.kind]}</span></CardTitle>
              <p className="text-sm text-muted-foreground">
                {p.seller} ({p.sellerEmail}) · {price(p.priceCents, p.currency)} · {t.product[p.status]} · {t.sales(p.sales)}
                {p.reviewNote && t.reason(p.reviewNote)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {p.status === 'pending' && (
                <>
                  <Button onClick={() => review(p, 'publish')} disabled={pending} aria-label={t.publishLabel(p.title)}>{t.publish}</Button>
                  <Button variant="outline" onClick={() => review(p, 'reject')} disabled={pending} aria-label={t.rejectLabel(p.title)}>{t.reject}</Button>
                </>
              )}
              {p.status === 'published' && (
                <Button variant="outline" onClick={() => review(p, 'retire')} disabled={pending} aria-label={t.retireLabel(p.title)}>{t.retire}</Button>
              )}
              {(p.status === 'published' || p.status === 'retired') && (
                <Button variant="outline" onClick={() => gift(p)} disabled={pending} aria-label={t.giftLabel(p.title)}>{t.gift}</Button>
              )}
            </div>
          </Card>
        ))}
      </section>

      <section aria-labelledby="vendeurs" className="space-y-3">
        <h2 id="vendeurs" className="text-xl font-semibold">{t.sellers(sellers.length)}</h2>
        {sellers.length === 0 && <CardDescription>{t.noSellers}</CardDescription>}
        {sellers.map((s) => (
          <Card key={s.userId} className="space-y-3">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 space-y-1">
                <CardTitle>{s.name}</CardTitle>
                <p className="text-sm text-muted-foreground">{s.email} · {a0.status[s.status]} · {t.share(s.sharePct)}</p>
                <p className="text-sm">
                  {t.sales(s.sales)} · {a0.pending} {price(s.pendingCents)} · {a0.available} {price(s.availableCents)} · {a0.paid} {price(s.paidCents)}
                  {s.payoutInProgress && a0.payoutInProgress}
                  {!s.payoutsEnabled && a0.payoutIncomplete}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {s.status !== 'closed' && (
                  <Button variant="outline" onClick={() => updateSeller(s, { status: s.status === 'active' ? 'suspended' : 'active' })} disabled={pending}>
                    {s.status === 'active' ? a0.suspend : a0.reactivate}
                  </Button>
                )}
                <Button onClick={() => pay(s)} disabled={pending || !program.paymentEnabled || (!s.payoutInProgress && s.availableCents < program.minPayoutCents)}>
                  {s.payoutInProgress ? a0.resumePayout : a0.pay}
                </Button>
              </div>
            </div>
            {s.status !== 'closed' && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); updateSeller(s, { sharePct: Number(shares[s.userId]) }); }}>
                <label className="text-sm font-medium">
                  {t.shareOf(s.name)}
                  <input className={`${field} ml-2 w-20`} type="number" min={0} max={100} step={0.5} value={shares[s.userId] ?? String(s.sharePct)}
                    onChange={(e) => setShares({ ...shares, [s.userId]: e.target.value })} />
                </label>
                <Button type="submit" variant="outline" disabled={pending || (shares[s.userId] ?? String(s.sharePct)) === String(s.sharePct)}>{a0.save}</Button>
              </form>
            )}
          </Card>
        ))}
      </section>

      <section aria-labelledby="declaration" className="space-y-3">
        <h2 id="declaration" className="text-xl font-semibold">{t.report}</h2>
        <CardDescription>{t.reportHelp}</CardDescription>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); loadReport(); }}>
          <label className="text-sm font-medium">
            {t.year}
            <input className={`${field} ml-2 w-24`} type="number" min={2020} max={2100} value={year} onChange={(e) => setYear(e.target.value)} />
          </label>
          <Button type="submit" variant="outline" disabled={pending}>{t.show}</Button>
          {report && report.length > 0 && (
            <a href={csv(report)} download={t.csvName(year)} className="link text-sm">{t.download}</a>
          )}
        </form>
        {report && (report.length === 0 ? <CardDescription>{t.noSales(year)}</CardDescription> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t.caption(year)}</caption>
              <thead><tr><th scope="col" className="py-1">{t.seller}</th><th scope="col">{t.salesCol}</th>{t.quarters.map((q) => <th key={q} scope="col">{q}</th>)}<th scope="col">{t.commission}</th><th scope="col">{t.paidCol}</th></tr></thead>
              <tbody>
                {report.map((r) => (
                  <tr key={r.sellerId} className="border-t">
                    <td className="py-1">{r.name}<br /><span className="text-xs text-muted-foreground">{r.email}</span></td>
                    <td>{r.sales}</td>
                    {r.quarterCents.map((q, i) => <td key={i}>{price(q)}</td>)}
                    <td>{price(r.feesCents)}</td><td>{price(r.paidOutCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
    </div>
  );
}
