import type { Metadata } from 'next';
import Link from 'next/link';
import { PLACEMENT_MASTERY, PLACEMENT_TIME_LIMIT_S, type PlacementResultDto, type PlacementTopicDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { PlacementRunner } from './placement-runner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.placement.title };
}

export default async function PlacementPage() {
  const token = await serverAccessToken();
  let topics: PlacementTopicDto[] | null;
  let mine: PlacementResultDto[] | null = null;
  try {
    [topics, mine] = await Promise.all([
      apiGet<PlacementTopicDto[]>('/placement/topics'),
      token ? apiGet<PlacementResultDto[]>('/placement/mine', token) : Promise.resolve(null),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const t = (await getI18n()).t.placement;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted-foreground">
          {t.lead(Math.round(PLACEMENT_MASTERY * 100), PLACEMENT_TIME_LIMIT_S / 60)}
        </p>
      </header>
      {!token ? (
        <p>
          <Link href="/connexion?callbackUrl=/positionnement" className="link">{t.signIn}</Link>{t.signInTail}
        </p>
      ) : (topics ?? []).length === 0 ? (
        <p className="text-muted-foreground">{t.noTopic}</p>
      ) : (
        <PlacementRunner topics={topics ?? []} previous={mine ?? []} />
      )}
    </div>
  );
}
