'use client';

import { useEffect, useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { AffiliateCommissionStatus, AffiliateStatusDto, RedirectDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

/** Adhésion, lien d'invitation, soldes, commissions et coordonnées de versement (Stripe Connect). */
export function AffiliatePanel({ initial, returned }: { initial: AffiliateStatusDto; returned: 'retour' | 'relancer' | null }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.affiliation;
  const p = all.payouts;
  const intl = INTL_LOCALE[locale];
  const commissionLabel: Record<AffiliateCommissionStatus, string> = t.commissionStatus;
  const day = (iso: string) => new Date(iso).toLocaleDateString(intl);
  const money = (cents: number, currency?: string) => formatPrice(cents, currency, intl);
  const [status, setStatus] = useState(initial);
  const [accepted, setAccepted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { program, affiliate } = status;
  useEffect(() => setOrigin(window.location.origin), []);

  const run = (fn: () => Promise<void>) =>
    startTransition(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : p.failed);
      }
    });
  const join = () => run(async () => setStatus(await apiRequest<AffiliateStatusDto>('POST', '/me/affiliate', session?.accessToken, { acceptTerms: true })));
  const connect = () =>
    run(async () => {
      window.location.href = (await apiRequest<RedirectDto>('POST', '/me/affiliate/connect', session?.accessToken)).url;
    });
  const link = affiliate ? `${origin}/invitation/${affiliate.code}` : '';
  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    });

  const rules = (
    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
      {t.rules({ ...program, minPayout: money(program.minPayoutCents) }).map((rule) => <li key={rule}>{rule}</li>)}
    </ul>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead}</p>
        {!program.paymentEnabled && (
          <p className="mt-2 text-sm font-medium">{t.paymentClosed}</p>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {!affiliate ? (
        <Card>
          <CardTitle>{t.programRules}</CardTitle>
          {rules}
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); join(); }}>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
              <span>{t.accept}</span>
            </label>
            <Button type="submit" disabled={pending || !accepted}>{t.join}</Button>
          </form>
        </Card>
      ) : (
        <>
          {affiliate.status !== 'active' && (
            <p role="status" className="text-sm font-medium">
              {affiliate.status === 'suspended'
                ? t.suspended
                : t.closed}
            </p>
          )}
          <Card>
            <CardTitle>{t.yourLink}</CardTitle>
            <CardDescription>{t.code(affiliate.code, affiliate.commissionPct)}</CardDescription>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="invitation-link">{t.linkLabel}</label>
              <input id="invitation-link" readOnly value={link} className="min-w-0 flex-1 rounded-md border bg-card p-2 font-mono text-sm" onFocus={(e) => e.target.select()} />
              <Button variant="outline" onClick={copy} disabled={!link || affiliate.status !== 'active'}>{t.copy}</Button>
            </div>
            <p role="status" className="mt-2 text-sm">{copied ? t.copied : ''}</p>
          </Card>

          <Card>
            <CardTitle>{p.results}</CardTitle>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-muted-foreground">{t.referrals}</dt><dd className="text-lg font-semibold">{t.referralCount(affiliate.referrals, affiliate.converted)}</dd></div>
              <div><dt className="text-muted-foreground">{p.pending}</dt><dd className="text-lg font-semibold">{money(affiliate.pendingCents)}</dd></div>
              <div><dt className="text-muted-foreground">{p.available}</dt><dd className="text-lg font-semibold">{money(affiliate.availableCents)}</dd></div>
              <div><dt className="text-muted-foreground">{p.paid}</dt><dd className="text-lg font-semibold">{money(affiliate.paidCents)}</dd></div>
            </dl>
          </Card>

          <Card>
            <CardTitle>{p.details}</CardTitle>
            <CardDescription>
              {affiliate.payoutsEnabled
                ? p.ready
                : affiliate.connected
                  ? p.incomplete
                  : t.noDetails}
            </CardDescription>
            {returned === 'relancer' && <p role="status" className="mt-2 text-sm">{p.expired}</p>}
            {returned === 'retour' && !affiliate.payoutsEnabled && <p role="status" className="mt-2 text-sm">{p.checking}</p>}
            <Button className="mt-3" variant="outline" onClick={connect} disabled={pending || !program.paymentEnabled || affiliate.status !== 'active'}>
              {affiliate.payoutsEnabled ? p.openStripe : affiliate.connected ? p.complete : p.enter}
            </Button>
          </Card>

          <section aria-labelledby="commissions" className="space-y-2">
            <h2 id="commissions" className="text-xl font-semibold">{t.commissions}</h2>
            {affiliate.commissions.length === 0 ? (
              <CardDescription>{t.noCommission}</CardDescription>
            ) : (
              <table className="w-full text-left text-sm">
                <thead><tr><th scope="col" className="py-1">{p.date}</th><th scope="col">{t.amount}</th><th scope="col">{t.state}</th><th scope="col">{t.availableOn}</th></tr></thead>
                <tbody>
                  {affiliate.commissions.map((c, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-1">{day(c.createdAt)}</td><td>{money(c.amountCents, c.currency)}</td>
                      <td>{commissionLabel[c.status]}</td><td>{c.status === 'pending' ? day(c.availableAt) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {affiliate.payouts.length > 0 && (
            <section aria-labelledby="payouts" className="space-y-2">
              <h2 id="payouts" className="text-xl font-semibold">{p.payouts}</h2>
              <ul className="space-y-1 text-sm">
                {affiliate.payouts.map((po, i) => (
                  <li key={i}>{day(po.createdAt)} · {money(po.amountCents, po.currency)} · {p.status[po.status]}</li>
                ))}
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
