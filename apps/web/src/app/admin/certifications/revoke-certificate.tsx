'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

/** Révocation en deux temps : ouvrir, puis donner le motif (affiché publiquement) et confirmer. */
export function RevokeCertificate({ serial }: { serial: string }) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.admin.certifications;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={t.revokeLabel(serial)}>{t.revoke}</Button>;
  const submit = () =>
    startTransition(async () => {
      setError(null);
      try {
        await apiRequest('POST', `/certificates/${encodeURIComponent(serial)}/revoke`, session?.accessToken, { reason });
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : all.admin.actionFailed);
      }
    });
  return (
    <form className="space-y-2 rounded-md border p-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label className="block text-sm font-medium">
        {t.reason}
        <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} maxLength={500} className="mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal" />
      </label>
      <p className="text-xs text-muted-foreground">{t.revokeWarning}</p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending || reason.trim().length < 5}>{t.confirmRevoke}</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>{t.cancel}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    </form>
  );
}
