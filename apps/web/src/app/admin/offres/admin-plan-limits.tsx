'use client';

import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import { LAB_CATEGORIES, type BillingPlanDto, type PlanLimitsInput } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

const field = 'mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-ring';

const CAPS = ['ai.questions_per_day', 'ai.diagnostics_per_month', 'labs.hours_per_month'] as const;
type CapKey = (typeof CAPS)[number];

/** Valeur affichée dans le champ : vide pour « sans plafond ». */
const toField = (v: unknown) => (typeof v === 'number' ? String(v) : '');

function PlanForm({ plan }: { plan: BillingPlanDto }) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.admin.plans;
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const cats = plan.features['labs.categories'];
  const [caps, setCaps] = useState<Record<CapKey, string>>(
    Object.fromEntries(CAPS.map((c) => [c, toField(plan.features[c])])) as Record<CapKey, string>,
  );
  const [allLabs, setAllLabs] = useState(!Array.isArray(cats));
  const [categories, setCategories] = useState<string[]>(Array.isArray(cats) ? (cats as string[]) : ['linux']);

  const save = () =>
    startTransition(async () => {
      setMessage(null);
      const body = {
        ...Object.fromEntries(CAPS.map((c) => [c, caps[c].trim() === '' ? 'unlimited' : Number(caps[c])])),
        'labs.categories': allLabs ? 'all' : categories,
      } as PlanLimitsInput;
      try {
        await apiRequest<void>('PATCH', `/admin/billing/plans/${plan.code}/limits`, session?.accessToken, body);
        setMessage({ text: t.saved, error: false });
      } catch (e) {
        setMessage({ text: e instanceof Error ? e.message : all.admin.saveFailed, error: true });
      }
    });

  return (
    <Card>
      <CardTitle>{plan.name}</CardTitle>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {CAPS.map((c) => (
            <label key={c} className="text-sm font-medium">
              {t.caps[c]}
              <input
                type="number"
                min={0}
                max={100000}
                inputMode="numeric"
                placeholder={t.unlimited}
                className={field}
                value={caps[c]}
                onChange={(e) => setCaps((v) => ({ ...v, [c]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        <fieldset className="text-sm">
          <legend className="font-medium">{t.categories}</legend>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" checked={allLabs} onChange={(e) => setAllLabs(e.target.checked)} />
            {t.allCategories}
          </label>
          {!allLabs && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              {LAB_CATEGORIES.map((c) => (
                <label key={c} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={categories.includes(c)}
                    onChange={(e) => setCategories((list) => (e.target.checked ? [...list, c] : list.filter((x) => x !== c)))}
                  />
                  {all.labCategory[c]}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || (!allLabs && categories.length === 0)}>{all.admin.save}</Button>
          <div role="status" aria-live="polite" className="text-sm">
            {message && !message.error && message.text}
          </div>
          {message?.error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{message.text}</p>}
        </div>
      </form>
    </Card>
  );
}

/** Plafonds des offres individuelles : appliqués dès que le paiement est ouvert, et affichés sur /tarifs. */
export function AdminPlanLimits({ plans, paymentEnabled, trialDays }: { plans: BillingPlanDto[]; paymentEnabled: boolean; trialDays: number }) {
  const { t: all } = useI18n();
  const t = all.admin.plans;
  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted-foreground">{t.lead}</p>
        {!paymentEnabled && <CardDescription>{t.notApplied}</CardDescription>}
        {paymentEnabled && <CardDescription>{t.trial(trialDays)}</CardDescription>}
      </div>
      {plans.map((p) => (
        <PlanForm key={p.code} plan={p} />
      ))}
    </div>
  );
}
