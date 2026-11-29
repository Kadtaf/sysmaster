import type { Metadata } from 'next';
import Link from 'next/link';
import { PLACEMENT_MASTERY, PLACEMENT_TIME_LIMIT_S, type PlacementResultDto, type PlacementTopicDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { serverAccessToken } from '@/lib/session';
import { PlacementRunner } from './placement-runner';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Test de positionnement' };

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
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Test de positionnement</h1>
        <p className="text-muted-foreground">
          Quelques questions de difficulté croissante pour estimer votre niveau dans un domaine, puis les parcours,
          cours et certifications qui vous correspondent. Un niveau est considéré comme acquis à partir de{' '}
          {Math.round(PLACEMENT_MASTERY * 100)} % de bonnes réponses. Vous avez {PLACEMENT_TIME_LIMIT_S / 60} minutes ;
          rien n’est noté ni affiché aux autres, et vous pouvez recommencer quand vous voulez.
        </p>
      </header>
      {!token ? (
        <p>
          <Link href="/connexion?callbackUrl=/positionnement" className="link">Connectez-vous</Link> pour passer le test :
          le résultat sert à personnaliser votre tableau de bord.
        </p>
      ) : (topics ?? []).length === 0 ? (
        <p className="text-muted-foreground">Aucun domaine n’a encore assez de questions relues pour un test.</p>
      ) : (
        <PlacementRunner topics={topics ?? []} previous={mine ?? []} />
      )}
    </div>
  );
}
