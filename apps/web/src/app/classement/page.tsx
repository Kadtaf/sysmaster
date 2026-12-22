import type { Metadata } from 'next';
import type { DashboardDto, LeaderboardDto, LeaderboardEntryDto } from '@sysmaster/contracts';
import { Trophy } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { serverAccessToken } from '@/lib/session';
import { cn } from '@/lib/utils';
import { VisibilityToggle } from './visibility-toggle';
import { getI18n } from '@/i18n/server';
import type { Messages } from '@/i18n/messages';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.leaderboard.title };
}

function Row({ e, t }: { e: LeaderboardEntryDto; t: Messages['leaderboard'] }) {
  return (
    <li className={cn('flex items-center gap-3 rounded-md px-3 py-2', e.isMe && 'bg-primary/10 font-medium')}>
      <span className="w-8 text-right font-mono text-muted-foreground">{e.position}</span>
      <span className="flex-1">{e.name}{e.isMe && t.you}</span>
      <span className="text-xs text-muted-foreground">{t.level(e.level)}</span>
      <span className="w-20 text-right font-mono">{e.totalXp} XP</span>
    </li>
  );
}

export default async function LeaderboardPage() {
  const token = await serverAccessToken();
  const { t: all } = await getI18n();
  const t = all.leaderboard;
  let board: LeaderboardDto | null;
  let dashboard: DashboardDto | null = null;
  try {
    [board, dashboard] = await Promise.all([
      apiGet<LeaderboardDto>('/gamification/leaderboard?limit=50', token),
      token ? apiGet<DashboardDto>('/me/dashboard', token) : Promise.resolve(null),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const top = board?.top ?? [];
  const me = board?.me ?? null;
  const meOutsideTop = me && !top.some((e) => e.isMe);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold"><Trophy className="size-7 text-primary" aria-hidden /> {t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {t.lead}
        </p>
      </div>

      <Card>
        {top.length === 0 ? (
          <CardDescription>{t.empty}</CardDescription>
        ) : (
          <ol className="space-y-1 text-sm" aria-label={t.top}>
            {top.map((e) => <Row key={`${e.position}-${e.name}`} e={e} t={t} />)}
          </ol>
        )}
        {meOutsideTop && (
          <ol className="mt-3 border-t pt-3 text-sm" aria-label={t.yourRank}><Row e={me} t={t} /></ol>
        )}
      </Card>

      {dashboard && (
        <Card>
          <CardTitle>{t.visibility}</CardTitle>
          <CardDescription className="mb-4">
            {dashboard.gamification.showInLeaderboard
              ? t.visible
              : t.hidden}
          </CardDescription>
          <VisibilityToggle visible={dashboard.gamification.showInLeaderboard} />
        </Card>
      )}
    </div>
  );
}
