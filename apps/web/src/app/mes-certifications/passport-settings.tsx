'use client';

import type { MySkillPassportDto } from '@sysmaster/contracts';
import { Copy, ExternalLink } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useId, useState, useTransition } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

/** Passeport public : désactivé par défaut ; le désactiver rend l'ancien lien inutilisable. */
export function PassportSettings({ site, initial }: { site: string; initial: string | null }) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.passport;
  const id = useId();
  const [token, setToken] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const url = token && `${site}/passeport/${token}`;

  const change = (enabled: boolean) =>
    startTransition(async () => {
      try {
        const next = await apiRequest<MySkillPassportDto>('PUT', '/me/skill-passport', session?.accessToken, { enabled });
        setToken(next.token);
        setMessage({ ok: true, text: next.token ? t.enabled : t.disabled });
      } catch {
        setMessage({ ok: false, text: all.myCerts.visibilityFailed });
      }
    });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url!);
      setMessage({ ok: true, text: all.verify.copied });
    } catch {
      setMessage({ ok: false, text: all.verify.copyFailed });
    }
  };

  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold leading-tight">{t.title}</h2>
      <p id={`${id}-help`} className="max-w-3xl text-sm text-muted-foreground">{t.help}</p>
      <div className="flex items-center gap-2">
        <input
          id={`${id}-on`} type="checkbox" className="size-4" checked={token !== null} disabled={pending}
          onChange={(e) => change(e.target.checked)} aria-describedby={`${id}-help`}
        />
        <label htmlFor={`${id}-on`} className="text-sm font-medium">{t.enable}</label>
      </div>
      {url && (
        <>
          <p className="font-mono text-sm break-all">{url}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void copy()}><Copy className="size-4" aria-hidden /> {t.copy}</Button>
            <a href={`/passeport/${token}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <ExternalLink className="size-4" aria-hidden /> {t.open}
            </a>
          </div>
        </>
      )}
      <p role="status" aria-live="polite" className={`min-h-5 text-sm ${message?.ok === false ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground'}`}>
        {message?.text ?? ''}
      </p>
    </Card>
  );
}
