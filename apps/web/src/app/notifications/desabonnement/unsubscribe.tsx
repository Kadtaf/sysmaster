'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { NotificationType } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

export function Unsubscribe({ token }: { token: string }) {
  const t = useI18n().t.unsubscribe;
  const [done, setDone] = useState<NotificationType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!token) return <p className="text-muted-foreground">{t.incomplete}</p>;
  if (done) {
    return (
      <div className="space-y-2">
        <p role="status">{t.done(t.types[done])}</p>
        <p className="text-sm text-muted-foreground">
          {t.stillVisible}{' '}
          <Link href="/notifications" className="link">{t.notifications}</Link>.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">{t.lead}</p>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <Button disabled={pending}
        onClick={() => start(async () => {
          try {
            setDone((await apiRequest<{ type: NotificationType }>('POST', '/notifications/unsubscribe', undefined, { token })).type);
          } catch (e) {
            setError(e instanceof Error ? e.message : t.failed);
          }
        })}>
        {t.button}
      </Button>
    </div>
  );
}
