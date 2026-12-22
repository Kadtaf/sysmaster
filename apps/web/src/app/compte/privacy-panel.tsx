'use client';

import type { PrivacyStatusDto } from '@sysmaster/contracts';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { publicApiBase } from '@/lib/api-base';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

/** Export de mes données (droit d'accès et portabilité) et suppression du compte (droit à l'effacement). */
export function PrivacyPanel({ status }: { status: PrivacyStatusDto }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.privacyPanel;
  const dateFmt = (iso: string) => new Date(iso).toLocaleString(INTL_LOCALE[locale], { dateStyle: 'long', timeStyle: 'short' });
  const router = useRouter();
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      setError(null);
      try {
        await fn();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : t.failed);
      }
    });

  const download = () =>
    run(async () => {
      const res = await fetch(`${publicApiBase}/me/privacy/export`, { headers: { Authorization: `Bearer ${session?.accessToken}` } });
      if (!res.ok) throw new Error(t.exportFailed(res.status));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = t.fileName;
      a.click();
      URL.revokeObjectURL(url);
    });

  const e = status.erasure;
  return (
    <div className="mt-4 space-y-6">
      <section>
        <h3 className="font-medium">{t.download}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.downloadLead}
        </p>
        <Button variant="outline" size="sm" className="mt-3" disabled={pending} onClick={download}>
          <Download className="size-4" aria-hidden /> {t.downloadButton}
        </Button>
      </section>

      <section>
        <h3 className="font-medium">{t.erase}</h3>
        {e.status === 'scheduled' ? (
          <div className="mt-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm dark:bg-red-950/30">
            <p>
              {t.scheduled} <strong>{dateFmt(e.dueAt)}</strong>. {t.scheduledTail}
            </p>
            {e.cancellable && (
              <Button variant="outline" size="sm" className="mt-3" disabled={pending}
                onClick={() => run(() => apiRequest('DELETE', '/me/privacy/erasure', session?.accessToken))}>
                {t.cancel}
              </Button>
            )}
          </div>
        ) : (
          <form
            className="mt-2 space-y-3 text-sm"
            onSubmit={(ev) => {
              ev.preventDefault();
              run(() => apiRequest('POST', '/me/privacy/erasure', session?.accessToken, { confirmation }));
            }}
          >
            <p className="text-muted-foreground">
              {t.eraseLead(status.graceDays)}
            </p>
            <p className="text-muted-foreground">
              {t.eraseMoney}
            </p>
            <label className="block">
              {t.confirmPrefix} <code className="font-mono">{status.confirmation}</code>
              <input
                value={confirmation}
                onChange={(ev) => setConfirmation(ev.target.value)}
                className="mt-1 block w-full max-w-xs rounded-md border bg-background px-3 py-2 font-mono"
                autoComplete="off"
              />
            </label>
            <Button type="submit" size="sm" className="bg-red-600 text-white hover:bg-red-700"
              disabled={pending || confirmation.trim() !== status.confirmation}>
              {t.request}
            </Button>
          </form>
        )}
      </section>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
