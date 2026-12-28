'use client';

import type { ConfirmHolderDto } from '@sysmaster/contracts';
import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError, apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

/**
 * Nom masqué par le titulaire : un tiers saisit le nom qu'on lui a donné, le serveur répond
 * seulement s'il correspond. Le nom enregistré n'est jamais envoyé au navigateur.
 */
export function ConfirmHolderForm({ serial }: { serial: string }) {
  const { t: all } = useI18n();
  const t = all.verify;
  const id = useId();
  const [name, setName] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const r = await apiRequest<ConfirmHolderDto>('POST', `/certificates/${encodeURIComponent(serial)}/confirm-holder`, undefined, { name });
        setResult(r.matches ? { ok: true, text: t.confirmYes } : { ok: false, text: t.confirmNo });
      } catch (err) {
        setResult({ ok: false, text: err instanceof ApiError && err.status === 429 ? t.confirmTooMany : err instanceof ApiError && err.status === 400 ? err.message : t.confirmFailed });
      }
    });
  };

  return (
    <form onSubmit={submit} className="space-y-2" aria-describedby={`${id}-lead`}>
      <h2 className="font-semibold">{t.confirmTitle}</h2>
      <p id={`${id}-lead`} className="text-sm text-muted-foreground">{t.confirmLead}</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-56 flex-1 flex-col gap-1">
          <label htmlFor={`${id}-name`} className="text-sm font-medium">{t.confirmLabel}</label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={200}
            autoComplete="off"
            className="h-10 rounded-md border bg-background px-3 text-sm"
          />
        </div>
        <Button type="submit" disabled={pending}>{t.confirmSubmit}</Button>
      </div>
      <p role="status" aria-live="polite" className={`min-h-5 text-sm font-medium ${result ? (result.ok ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400') : ''}`}>
        {result?.text ?? ''}
      </p>
    </form>
  );
}
