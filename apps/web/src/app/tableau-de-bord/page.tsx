import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { DashboardDto, SkillProgressDto } from '@sysmaster/contracts';
import { ArrowRight, Flame, Sparkles, Trophy } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { BadgeIcon } from '@/components/badge-icon';
import { ProgressBar } from '@/components/progress-bar';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.dashboard.title };
}

function SkillList({ skills, empty, label }: { skills: SkillProgressDto[]; empty: string; label: (name: string, done: number, total: number) => string }) {
  if (skills.length === 0) return <CardDescription>{empty}</CardDescription>;
  return (
    <ul className="mt-3 space-y-3">
      {skills.map((s) => (
        <li key={s.code}>
          <ProgressBar value={s.pct} label={label(s.name, s.completedLessons, s.totalLessons)} />
        </li>
      ))}
    </ul>
  );
}

export default async function DashboardPage() {
  const token = await serverAccessToken();
  if (!token) redirect('/connexion?callbackUrl=/tableau-de-bord');
  const { locale, t: all } = await getI18n();
  const t = all.dashboard;
  const intl = INTL_LOCALE[locale];

  let data: DashboardDto | null;
  try {
    data = await apiGet<DashboardDto>('/me/dashboard', token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!data) redirect('/connexion?callbackUrl=/tableau-de-bord');

  const g = data.gamification;
  const levelSpan = g.nextLevel ? g.nextLevel.minXp - g.currentLevelXp : 0;
  const levelPct = g.nextLevel && levelSpan > 0 ? (100 * (g.totalXp - g.currentLevelXp)) / levelSpan : 100;
  const earned = g.badges.filter((b) => b.earnedAt);
  const locked = g.badges.filter((b) => !b.earnedAt);
  const started = data.skills.filter((s) => s.completedLessons > 0);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <div className="flex items-baseline justify-between gap-4">
            <CardTitle>{t.level(g.level, g.levelTitle)}</CardTitle>
            <span className="font-mono text-sm">{g.totalXp} XP</span>
          </div>
          <div className="mt-4">
            <ProgressBar
              value={levelPct}
              label={g.nextLevel ? t.towards(g.nextLevel.title, g.nextLevel.minXp) : t.maxLevel}
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {t.counts(g.lessonsCompleted, g.diagnosticsCompleted, g.pathsCompleted)}
          </p>
        </Card>
        <Card>
          <CardTitle className="flex items-center gap-2"><Flame className="size-5 text-orange-500" aria-hidden /> {t.streak}</CardTitle>
          <p className="mt-2 text-3xl font-bold">{t.days(g.streakDays)}</p>
          <CardDescription>
            {t.record(t.days(g.longestStreak))}
          </CardDescription>
        </Card>
      </div>

      <Card>
        <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-primary" aria-hidden /> {t.next}</CardTitle>
        <ul className="mt-3 space-y-2">
          {data.recommendations.map((r) => (
            <li key={r.href}>
              <Link href={r.href} className="inline-flex items-center gap-1 link">
                {r.text} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </li>
          ))}
          {data.recommendations.length === 0 && (
            <CardDescription>{t.allDone} <Link href="/parcours" className="link">{t.pickAnother}</Link></CardDescription>
          )}
        </ul>
      </Card>

      {data.enrollments.length > 0 && (
        <Card>
          <CardTitle>{t.myPaths}</CardTitle>
          <ul className="mt-4 space-y-4">
            {data.enrollments.map((e) => (
              <li key={e.pathSlug}>
                <Link href={`/parcours/${e.pathSlug}`} className="font-medium hover:underline">{e.pathTitle}</Link>
                <div className="mt-1"><ProgressBar value={e.progressPct} label={e.completedAt ? t.done : t.progress} /></div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardTitle>{t.strengths}</CardTitle>
          <CardDescription>{t.strengthsText}</CardDescription>
          <SkillList skills={data.strengths} empty={t.strengthsEmpty} label={t.skillLessons} />
        </Card>
        <Card>
          <CardTitle>{t.weaknesses}</CardTitle>
          <CardDescription>{t.weaknessesText}</CardDescription>
          <SkillList skills={data.weaknesses} empty={t.weaknessesEmpty} label={t.skillLessons} />
        </Card>
      </div>

      {started.length > 0 && (
        <Card>
          <CardTitle>{t.skillsMap}</CardTitle>
          <SkillList skills={data.skills} empty="" label={t.skillLessons} />
        </Card>
      )}

      <Card>
        <div className="flex items-baseline justify-between">
          <CardTitle>{t.badges}</CardTitle>
          <span className="text-sm text-muted-foreground">{earned.length} / {g.badges.length}</span>
        </div>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[...earned, ...locked].map((b) => (
            <li key={b.code} className={cn('flex gap-3 rounded-lg border p-3', !b.earnedAt && 'border-dashed bg-muted/40')}>
              <BadgeIcon name={b.icon} className={cn('size-8 shrink-0', b.earnedAt ? 'text-primary' : 'text-muted-foreground')} />
              <div>
                <p className="font-medium">
                  {b.name} <Badge className="ml-1 align-middle">{(all.labels.rarity as Record<string, string>)[b.rarity] ?? b.rarity}</Badge>
                </p>
                <p className="text-xs text-muted-foreground">{b.description}</p>
                <p className="mt-1 text-xs">
                  {b.earnedAt
                    ? t.earnedOn(new Date(b.earnedAt).toLocaleDateString(intl, { dateStyle: 'long' }))
                    : t.notEarned}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardTitle>{t.recentXp}</CardTitle>
          {g.recentXp.length === 0 ? (
            <CardDescription>{t.noXp}</CardDescription>
          ) : (
            <ul className="mt-3 space-y-1 text-sm">
              {g.recentXp.map((x, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>{(all.labels.xpReason as Record<string, string>)[x.reason] ?? x.reason}</span>
                  <span className="font-mono text-muted-foreground">
                    +{x.amount} · {new Date(x.at).toLocaleDateString(intl)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle className="flex items-center gap-2"><Trophy className="size-5 text-primary" aria-hidden /> {t.howXp}</CardTitle>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {t.xpRules.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <Link href="/classement" className="mt-3 inline-block text-sm link">{t.seeLeaderboard}</Link>
        </Card>
      </div>
    </div>
  );
}
