import type { LearningPathSummary } from '@sysmaster/contracts';
import { useRouter } from 'expo-router';
import { Badge, Body, Card, ErrorView, Loading, OfflineBanner, Row, Screen, Title } from '../../components/ui';
import { useI18n } from '../../i18n';
import { useApi } from '../../lib/use-api';

export default function Academy() {
  const router = useRouter();
  const { t } = useI18n();
  const q = useApi<LearningPathSummary[]>('/learning/paths');
  return (
    <Screen onRefresh={q.reload} refreshing={q.loading && Boolean(q.data)}>
      <Title>{t.academy.title}</Title>
      <OfflineBanner since={q.offlineSince} />
      <Card onPress={() => router.navigate('/positionnement')} label={t.academy.placementLabel} hint={t.academy.placementHint}>
        <Body style={{ fontWeight: '700' }}>{t.academy.placementTitle}</Body>
        <Body muted>{t.academy.placementText}</Body>
      </Card>
      {q.loading && !q.data && <Loading />}
      {q.error && <ErrorView error={q.error} onRetry={q.reload} />}
      {q.data?.map((p) => (
        <Card key={p.slug} onPress={() => router.navigate(`/parcours/${p.slug}`)} label={p.title} hint={p.summary}>
          <Body style={{ fontWeight: '700' }}>{p.title}</Body>
          <Body muted numberOfLines={3}>{p.summary}</Body>
          <Row>
            <Badge>{t.labels.difficulty[p.difficulty]}</Badge>
            <Badge>{t.academy.courses(p.courseCount)}</Badge>
            {p.estHours ? <Badge>{t.common.hours(p.estHours)}</Badge> : null}
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
