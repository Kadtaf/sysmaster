'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import { CheckCheck } from 'lucide-react';
import { RETENTION_DAYS } from '@sysmaster/contracts';
import type { NotificationDto, NotificationListDto, NotificationPreferenceDto, NotificationType } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

export function NotificationsView({ list, preferences }: { list: NotificationListDto; preferences: NotificationPreferenceDto[] }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.notificationsPage;
  const TYPE_LABELS: Record<NotificationType, string> = t.types;
  const CHANNEL_LABELS = t.channels;
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_LOCALE[locale], { dateStyle: 'medium', timeStyle: 'short' });
  const token = session?.accessToken;
  const router = useRouter();
  const [prefs, setPrefs] = useState(preferences);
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

  const open = (n: NotificationDto) => {
    if (!n.read) void apiRequest('POST', `/me/notifications/${n.id}/read`, token).catch(() => undefined);
  };

  const toggle = (p: NotificationPreferenceDto) =>
    run(async () => {
      const next = await apiRequest<NotificationPreferenceDto[]>('PUT', '/me/notifications/preferences', token, {
        preferences: [{ ...p, enabled: !p.enabled }],
      });
      setPrefs(next);
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        {list.unread > 0 && (
          <Button variant="outline" size="sm" className="ml-auto" disabled={pending}
            onClick={() => run(() => apiRequest('POST', '/me/notifications/read-all', token))}>
            <CheckCheck className="size-4" aria-hidden /> {t.markAll}
          </Button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {list.items.length === 0 ? (
        <p className="text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {list.items.map((n) => {
            const content = (
              <>
                <span className="flex items-start gap-2">
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label={t.unread} />}
                  <span className={cn('font-medium', n.read && 'font-normal text-muted-foreground')}>{n.title}</span>
                </span>
                {n.body && <span className="block text-sm text-muted-foreground">{n.body}</span>}
                <span className="block text-xs text-muted-foreground">{when(n.createdAt)}</span>
              </>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link href={n.href} onClick={() => open(n)} className="block space-y-1 p-3 hover:bg-muted/50">{content}</Link>
                ) : (
                  <div className="space-y-1 p-3">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Card>
        <CardTitle>{t.settings}</CardTitle>
        <p className="mt-1 text-sm text-muted-foreground">
          {list.emailEnabled
            ? t.emailOn
            : t.emailOff}{' '}
          {list.pushEnabled
            ? t.pushOn
            : t.pushOff}{' '}
          {t.retention(Math.round(RETENTION_DAYS.readNotifications / 30))}
        </p>
        <table className="mt-3 w-full table-fixed text-left text-sm [overflow-wrap:anywhere]">
          <thead>
            <tr className="text-muted-foreground">
              <th scope="col" className="py-1 font-normal">{t.type}</th>
              <th scope="col" className="w-14 py-1 text-center text-xs font-normal sm:w-28 sm:text-sm">{t.colInApp}</th>
              <th scope="col" className="w-14 py-1 text-center text-xs font-normal sm:w-28 sm:text-sm">{t.colEmail}</th>
              <th scope="col" className="w-14 py-1 text-center text-xs font-normal sm:w-28 sm:text-sm">{t.colPush}</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(TYPE_LABELS) as NotificationType[]).map((type) => (
              <tr key={type} className="border-t">
                <th scope="row" className="py-2 pr-4 font-normal">{TYPE_LABELS[type]}</th>
                {(['in_app', 'email', 'push'] as const).map((channel) => {
                  const p = prefs.find((x) => x.type === type && x.channel === channel);
                  if (!p) return <td key={channel} />;
                  return (
                    <td key={channel} className="py-2 text-center">
                      <input type="checkbox" checked={p.enabled} disabled={pending} onChange={() => toggle(p)} className="size-4"
                        aria-label={`${TYPE_LABELS[type]} : ${CHANNEL_LABELS[channel]}`} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
