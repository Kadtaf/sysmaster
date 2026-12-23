import type { CourseDetail } from '@sysmaster/contracts';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Badge, Body, Card, ErrorView, Loading, OfflineBanner, Row, Screen, Title } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { translationNotice } from '../../../lib/content-translation';
import { useApi } from '../../../lib/use-api';

export default function CourseScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const q = useApi<CourseDetail>(`/learning/courses/${encodeURIComponent(slug)}`);
  if (q.loading && !q.data) return <Screen><Loading /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorView error={q.error ?? new Error()} onRetry={q.reload} /></Screen>;
  const course = q.data;
  const notice = translationNotice(locale, course.translation, t.labels.contentTranslation);
  return (
    <Screen onRefresh={q.reload} refreshing={q.loading}>
      <Stack.Screen options={{ title: course.title }} />
      <OfflineBanner since={q.offlineSince} />
      <Title>{course.title}</Title>
      <Body>{course.summary}</Body>
      {notice ? <Body muted>{notice}</Body> : null}
      <Row>
        <Badge>{t.labels.platform[course.platform] ?? course.platform}</Badge>
        <Badge>{t.labels.difficulty[course.difficulty]}</Badge>
      </Row>
      {/* Absent d'une copie hors ligne enregistrée avant cette version. */}
      {(course.prerequisites ?? []).length > 0 && (
        <Card>
          <Title level={2}>{t.course.before}</Title>
          <Body muted>{t.course.beforeText}</Body>
          {course.prerequisites.map((p) => (
            <Card
              key={p.slug}
              onPress={() => router.navigate(`/cours/${p.slug}`)}
              label={[p.title, p.completed ? t.course.doneLower : null, p.skills.map((s) => s.name).join(', ')].filter(Boolean).join(', ')}
            >
              <Body style={{ fontWeight: '600' }}>{p.title}</Body>
              <Body muted>{p.skills.map((s) => s.name).join(', ')}</Body>
              {p.completed && <Row><Badge>{t.course.done}</Badge></Row>}
            </Card>
          ))}
        </Card>
      )}
      {course.modules.map((m, mi) => (
        <Card key={m.title}>
          <Title level={2}>{t.course.module(mi + 1, m.title)}</Title>
          {m.lessons.map((l) => {
            const status = l.status ? t.labels.lessonStatus[l.status] : null;
            return (
              <Card
                key={l.slug}
                onPress={() => router.navigate(`/cours/${course.slug}/${l.slug}`)}
                label={[l.title, t.labels.lessonType[l.type] ?? l.type, status].filter(Boolean).join(', ')}
              >
                <Body style={{ fontWeight: '600' }}>{l.title}</Body>
                <Row>
                  <Badge>{t.labels.lessonType[l.type] ?? l.type}</Badge>
                  {l.estMinutes ? <Badge>{t.common.minutes(l.estMinutes)}</Badge> : null}
                  {status && <Badge>{status}</Badge>}
                </Row>
              </Card>
            );
          })}
        </Card>
      ))}
    </Screen>
  );
}
