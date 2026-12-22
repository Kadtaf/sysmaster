'use client';

import { useId, useState } from 'react';
import { useSession } from 'next-auth/react';
import type { CouponCheckDto, CouponUse } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

/**
 * « J'ai un code promo » : vérifié par l'API pour cet usage, puis remonté au parent, qui l'envoie
 * avec le paiement (le serveur le vérifie de nouveau). Replié par défaut.
 */
export function CouponField({ use, onChange }: { use: CouponUse; onChange: (coupon: CouponCheckDto | null) => void }) {
  const { data: session } = useSession();
  const { t } = useI18n();
  const id = useId();
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState<CouponCheckDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const apply = async () => {
    if (!code.trim()) return;
    setChecking(true);
    setError(null);
    try {
      const c = await apiRequest<CouponCheckDto>('GET', `/me/billing/coupons/${encodeURIComponent(code.trim())}?for=${use}`, session?.accessToken);
      setApplied(c);
      onChange(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.coupon.cannotCheck);
    } finally {
      setChecking(false);
    }
  };
  const remove = () => {
    setApplied(null);
    setCode('');
    onChange(null);
  };

  if (applied) {
    return (
      <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          {t.coupon.applied(applied.code, applied.percentOff)}
          {use === 'subscription' && t.coupon.forMonths(applied.subscriptionMonths)}.
        </span>
        <button type="button" onClick={remove} className="link text-sm">{t.coupon.remove}</button>
      </p>
    );
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">{t.coupon.have}</summary>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-xs font-medium">{t.coupon.label}</label>
          <input
            id={id}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void apply(); } }}
            autoComplete="off"
            maxLength={40}
            className="w-44 rounded-md border bg-background px-3 py-2 uppercase"
          />
        </div>
        <Button type="button" variant="outline" onClick={() => void apply()} disabled={checking || !code.trim()}>
          {checking ? t.coupon.checking : t.coupon.apply}
        </Button>
      </div>
      {error && <p role="alert" className="mt-1 text-red-600 dark:text-red-400">{error}</p>}
    </details>
  );
}
