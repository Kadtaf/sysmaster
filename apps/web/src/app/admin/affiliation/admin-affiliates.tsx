'use client';

import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { AdminAffiliateCommissionDto, AdminAffiliateDto, AffiliateProgramDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { INTL_LOCALE } from '@/i18n/config';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

const field = 'rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

/** Suivi des affiliés : suspension, taux, annulation d'une commission, versement. Chaque action est journalisée. */
export function AdminAffiliates({ affiliates: initial, program }: { affiliates: AdminAffiliateDto[]; program: AffiliateProgramDto }) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const { t: all, locale } = useI18n();
  const a0 = all.admin;
  const t = a0.affiliates;
  const intl = INTL_LOCALE[locale];
  const day = (iso: string) => new Date(iso).toLocaleDateString(intl);
  const price = (cents: number, currency?: string) => formatPrice(cents, currency, intl);
  const [affiliates, setAffiliates] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [commissions, setCommissions] = useState<AdminAffiliateCommissionDto[]>([]);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const refresh = async () => setAffiliates(await apiRequest<AdminAffiliateDto[]>('GET', '/admin/affiliates', token));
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

  const show = (a: AdminAffiliateDto) =>
    run(async () => {
      if (open === a.id) return setOpen(null);
      setCommissions(await apiRequest<AdminAffiliateCommissionDto[]>('GET', `/admin/affiliates/${a.id}/commissions`, token));
      setOpen(a.id);
    });
  const update = (a: AdminAffiliateDto, patch: { status?: 'active' | 'suspended'; commissionPct?: number }) =>
    run(async () => {
      await apiRequest('PATCH', `/admin/affiliates/${a.id}`, token, patch);
      await refresh();
      return patch.status ? a0.accountToggled(a.name, patch.status === 'active') : t.rateSet(a.name, patch.commissionPct ?? 0);
    });
  const pay = (a: AdminAffiliateDto) =>
    run(async () => {
      if (!window.confirm(a0.payConfirm(price(a.availableCents), a.name))) return;
      const { amountCents } = await apiRequest<{ amountCents: number }>('POST', `/admin/affiliates/${a.id}/payouts`, token);
      await refresh();
      return a0.paidTo(price(amountCents), a.name);
    });
  const voidOne = (a: AdminAffiliateDto, c: AdminAffiliateCommissionDto) =>
    run(async () => {
      const reason = window.prompt(t.voidReason);
      if (!reason || reason.trim().length < 3) return;
      await apiRequest('POST', `/admin/affiliate-commissions/${c.id}/void`, token, { reason });
      setCommissions(await apiRequest<AdminAffiliateCommissionDto[]>('GET', `/admin/affiliates/${a.id}/commissions`, token));
      await refresh();
      return t.voided;
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {t.lead(program.commissionPct, program.months, program.holdDays, price(program.minPayoutCents))}
        </p>
        {!program.paymentEnabled && <p className="mt-2 text-sm font-medium">{t.closed}</p>}
      </div>

      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{message.text}</p>}

      <section aria-labelledby="affiliates-list" className="space-y-3">
        <h2 id="affiliates-list" className="text-xl font-semibold">{t.list(affiliates.length)}</h2>
        {affiliates.length === 0 && <CardDescription>{t.none}</CardDescription>}
        {affiliates.map((a) => (
          <Card key={a.id} className="space-y-3">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 space-y-1">
                <CardTitle>{a.name} <span className="font-mono text-sm font-normal">{a.code}</span></CardTitle>
                <p className="text-sm text-muted-foreground">
                  {a.email} · {a0.status[a.status]} · {a.commissionPct}{locale === 'en' ? '%' : ' %'} · {t.since(day(a.joinedAt))}
                </p>
                <p className="text-sm">
                  {t.referrals(a.referrals, a.converted)} · {a0.pending} {price(a.pendingCents)} · {a0.available} {price(a.availableCents)} ·{' '}
                  {a0.paid} {price(a.paidCents)}
                  {a.payoutInProgress && a0.payoutInProgress}
                  {!a.payoutsEnabled && a0.payoutIncomplete}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => show(a)} disabled={pending} aria-expanded={open === a.id}>
                  {open === a.id ? t.hide : t.commissions}
                </Button>
                {a.status !== 'closed' && (
                  <Button variant="outline" onClick={() => update(a, { status: a.status === 'active' ? 'suspended' : 'active' })} disabled={pending}>
                    {a.status === 'active' ? a0.suspend : a0.reactivate}
                  </Button>
                )}
                <Button onClick={() => pay(a)} disabled={pending || !program.paymentEnabled || (!a.payoutInProgress && a.availableCents < program.minPayoutCents)}>
                  {a.payoutInProgress ? a0.resumePayout : a0.pay}
                </Button>
              </div>
            </div>
            {a.status !== 'closed' && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); update(a, { commissionPct: Number(rates[a.id]) }); }}>
                <label className="text-sm font-medium">
                  {t.rate(a.name)}
                  <input className={`${field} ml-2 w-20`} type="number" min={0} max={50} step={0.5} value={rates[a.id] ?? String(a.commissionPct)}
                    onChange={(e) => setRates({ ...rates, [a.id]: e.target.value })} />
                </label>
                <Button type="submit" variant="outline" disabled={pending || (rates[a.id] ?? String(a.commissionPct)) === String(a.commissionPct)}>{a0.save}</Button>
              </form>
            )}
            {open === a.id && (
              commissions.length === 0 ? <CardDescription>{t.noCommission}</CardDescription> : (
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{t.caption(a.name)}</caption>
                  <thead><tr><th scope="col" className="py-1">{t.date}</th><th scope="col">{t.payment}</th><th scope="col">{t.commissionCol}</th><th scope="col">{t.state}</th><th scope="col"><span className="sr-only">{t.action}</span></th></tr></thead>
                  <tbody>
                    {commissions.map((c) => (
                      <tr key={c.id} className="border-t">
                        <td className="py-1">{day(c.createdAt)}</td>
                        <td>{price(c.baseCents, c.currency)}</td>
                        <td>{price(c.amountCents, c.currency)}</td>
                        <td>{t.commission[c.status]}{c.status === 'pending' && t.availableOn(day(c.availableAt))}{c.voidReason && `${locale === 'en' ? ':' : ' :'} ${c.voidReason}`}</td>
                        <td>
                          {(c.status === 'pending' || c.status === 'available') && (
                            <Button variant="outline" onClick={() => voidOne(a, c)} disabled={pending} aria-label={t.voidLabel(day(c.createdAt))}>{t.void}</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}
