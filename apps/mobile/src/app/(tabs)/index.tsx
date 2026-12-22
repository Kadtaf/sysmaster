import type { DashboardDto } from '@sysmaster/contracts';
import { useRouter, type Href } from 'expo-router';
import { Button, Body, Card, ErrorView, Loading, ProgressBar, Row, Badge, Screen, Title } from '../../components/ui';
import { useI18n } from '../../i18n';
import { appRouteFor } from '../../lib/api';
import { useAuth } from '../../lib/auth/auth-context';
import { useApi } from '../../lib/use-api';

function Welcome() {
  const { signIn, error } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  return (
    <Screen>
      <Title>{t.home.welcomeTitle}</Title>
      <Body>{t.home.welcomeText}</Body>
      <Button title={t.common.signIn} onPress={() => void signIn()} />
      {error && <Body accessibilityRole="alert">{error}</Body>}
      <Button title={t.home.browse} variant="secondary" onPress={() => router.navigate('/academie')} />
    </Screen>
  );
}

function Dashboard() {
  const { profile } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const q = useApi<DashboardDto>('/me/dashboard');
  if (q.loading && !q.data) return <Screen><Loading /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorView error={q.error ?? new Error()} onRetry={q.reload} /></Screen>;
  const { gamification: g, enrollments, recommendations, weaknesses } = q.data;
  return (
    <Screen onRefresh={q.reload} refreshing={q.loading}>
      <Title>{t.home.hello(profile?.displayName)}</Title>
      <Card>
        <Body style={{ fontWeight: '700' }}>{t.home.level(g.level, g.levelTitle)}</Body>
        <Body>{t.home.xp(g.totalXp, g.streakDays)}</Body>
        {g.nextLevel && (
          <ProgressBar
            label={t.home.toLevel(g.nextLevel.level)}
            value={((g.totalXp - g.currentLevelXp) / Math.max(1, g.nextLevel.minXp - g.currentLevelXp)) * 100}
          />
        )}
      </Card>

      {recommendations.length > 0 && <Title level={2}>{t.home.todo}</Title>}
      {recommendations.map((r) => {
        const route = appRouteFor(r.href);
        return (
          <Card key={r.href} onPress={route ? () => router.navigate(route as Href) : undefined} label={r.text}>
            <Body>{r.text}</Body>
          </Card>
        );
      })}

      <Title level={2}>{t.home.myPaths}</Title>
      {enrollments.length === 0 && <Body muted>{t.home.noPaths}</Body>}
      {enrollments.map((e) => (
        <Card key={e.pathSlug} onPress={() => router.navigate(`/parcours/${e.pathSlug}`)} label={t.home.pathProgress(e.pathTitle, e.progressPct)}>
          <Body style={{ fontWeight: '700' }}>{e.pathTitle}</Body>
          <ProgressBar value={e.progressPct} label={e.completedAt ? t.home.pathDone : t.home.progress} />
        </Card>
      ))}

      {weaknesses.length > 0 && (
        <>
          <Title level={2}>{t.home.weaknesses}</Title>
          <Row>{weaknesses.map((s) => <Badge key={s.code}>{s.name} · {s.pct} %</Badge>)}</Row>
        </>
      )}
    </Screen>
  );
}

export default function Home() {
  const { status } = useAuth();
  if (status === 'loading') return <Screen><Loading /></Screen>;
  return status === 'signedIn' ? <Dashboard /> : <Welcome />;
}
