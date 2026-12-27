'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useId, useState, useTransition } from 'react';
import { apiPut } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

/** Le titulaire choisit si son nom s'affiche sur la page publique de ce certificat. */
export function NameVisibility({ serial, initial }: { serial: string; initial: boolean }) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.myCerts;
  const router = useRouter();
  const id = useId();
  const [shown, setShown] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const change = (next: boolean) =>
    startTransition(async () => {
      setShown(next);
      try {
        await apiPut(`/certificates/${encodeURIComponent(serial)}/visibility`, session?.accessToken, { holderNamePublic: next });
        setMessage({ ok: true, text: t.visibilitySaved(next) });
        router.refresh();
      } catch {
        setShown(!next);
        setMessage({ ok: false, text: t.visibilityFailed });
      }
    });

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <input
          id={`${id}-shown`}
          type="checkbox"
          className="size-4"
          checked={shown}
          disabled={pending}
          onChange={(e) => change(e.target.checked)}
          aria-describedby={`${id}-help`}
        />
        <label htmlFor={`${id}-shown`} className="text-sm font-medium">{t.visibility}</label>
      </div>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">{t.visibilityHelp}</p>
      <p role="status" aria-live="polite" className={`min-h-5 text-sm ${message?.ok === false ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground'}`}>
        {message?.text ?? ''}
      </p>
    </div>
  );
}
