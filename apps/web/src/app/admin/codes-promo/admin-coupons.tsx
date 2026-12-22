'use client';

import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { AdminCouponDto, CouponUse } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { INTL_LOCALE } from '@/i18n/config';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

const field = 'mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-ring';
const endOfDay = (d: string) => new Date(`${d}T23:59:59`).toISOString();

/** Créer un code, le suivre, le désactiver. Pourcentage et usages ne changent plus après création. */
export function AdminCoupons({ coupons: initial, paymentEnabled }: { coupons: AdminCouponDto[]; paymentEnabled: boolean }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.admin.coupons;
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(INTL_LOCALE[locale]) : null);
  const [coupons, setCoupons] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [form, setForm] = useState({ code: '', percentOff: '20', subscription: true, exam: true, months: '1', expires: '', max: '' });

  const run = (fn: () => Promise<void>) =>
    startTransition(async () => {
      setMessage(null);
      try {
        await fn();
      } catch (e) {
        setMessage({ text: e instanceof Error ? e.message : all.admin.actionFailed, error: true });
      }
    });

  const create = () =>
    run(async () => {
      const appliesTo = [form.subscription && 'subscription', form.exam && 'exam'].filter(Boolean) as CouponUse[];
      const c = await apiRequest<AdminCouponDto>('POST', '/admin/coupons', session?.accessToken, {
        code: form.code, percentOff: Number(form.percentOff), appliesTo, subscriptionMonths: Number(form.months),
        expiresAt: form.expires ? endOfDay(form.expires) : null, maxRedemptions: form.max ? Number(form.max) : null,
      });
      setCoupons((list) => [c, ...list]);
      setForm((f) => ({ ...f, code: '' }));
      setMessage({ text: t.created(c.code), error: false });
    });

  const toggle = (c: AdminCouponDto) =>
    run(async () => {
      const updated = await apiRequest<AdminCouponDto>('PATCH', `/admin/coupons/${c.id}`, session?.accessToken, { active: !c.active });
      setCoupons((list) => list.map((x) => (x.id === c.id ? updated : x)));
      setMessage({ text: t.toggled(c.code, updated.active), error: false });
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead}</p>
        {!paymentEnabled && <p className="mt-2 text-sm font-medium">{t.closed}</p>}
      </div>

      <Card>
        <CardTitle>{t.newCode}</CardTitle>
        <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); create(); }}>
          <label className="text-sm font-medium">
            {t.code}
            <input className={`${field} uppercase`} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required maxLength={32} autoComplete="off" />
          </label>
          <label className="text-sm font-medium">
            {t.percent}
            <input className={field} type="number" min={1} max={100} value={form.percentOff} onChange={(e) => setForm({ ...form, percentOff: e.target.value })} required />
          </label>
          <fieldset className="text-sm">
            <legend className="font-medium">{t.appliesTo}</legend>
            <label className="mr-4 inline-flex items-center gap-2">
              <input type="checkbox" checked={form.subscription} onChange={(e) => setForm({ ...form, subscription: e.target.checked })} /> {t.uses.subscription}
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.exam} onChange={(e) => setForm({ ...form, exam: e.target.checked })} /> {t.uses.exam}
            </label>
          </fieldset>
          <label className="text-sm font-medium">
            {t.months}
            <input className={field} type="number" min={1} max={36} value={form.months} onChange={(e) => setForm({ ...form, months: e.target.value })} disabled={!form.subscription} />
          </label>
          <label className="text-sm font-medium">
            {t.expires}
            <input className={field} type="date" value={form.expires} onChange={(e) => setForm({ ...form, expires: e.target.value })} />
          </label>
          <label className="text-sm font-medium">
            {t.max}
            <input className={field} type="number" min={1} value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value })} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={pending || !form.code.trim() || (!form.subscription && !form.exam)}>{t.create}</Button>
          </div>
        </form>
      </Card>

      {message && (
        <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{message.text}</p>
      )}

      <section aria-labelledby="coupons-list" className="space-y-3">
        <h2 id="coupons-list" className="text-xl font-semibold">{t.list(coupons.length)}</h2>
        {coupons.length === 0 && <CardDescription>{t.none}</CardDescription>}
        {coupons.map((c) => (
          <Card key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-mono font-semibold">{c.code}</p>
              <p className="text-sm text-muted-foreground">
                −{c.percentOff}{locale === 'en' ? '%' : ' %'} · {c.appliesTo.map((u: CouponUse) => t.uses[u]).join(t.and)}
                {c.appliesTo.includes('subscription') && t.monthsShort(c.subscriptionMonths)}
                {' · '}{t.redemptions(c.redemptions, c.maxRedemptions)}
                {c.expiresAt && t.until(day(c.expiresAt) ?? '')}
                {' · '}{c.active ? t.active : t.disabled}
              </p>
            </div>
            <Button variant="outline" onClick={() => toggle(c)} disabled={pending} aria-label={t.toggleLabel(c.active, c.code)}>
              {c.active ? t.deactivate : all.admin.reactivate}
            </Button>
          </Card>
        ))}
      </section>
    </div>
  );
}
