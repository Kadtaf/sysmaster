import type { CompleteLessonResult, LessonDetail } from '@sysmaster/contracts';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Markdown } from '../../../components/markdown';
import { Badge, Body, Button, Card, ErrorView, Loading, OfflineBanner, Row, Screen, Title } from '../../../components/ui';
import { ApiError, OfflineError } from '../../../lib/api';
import { useAuth } from '../../../lib/auth/auth-context';
import { useI18n } from '../../../i18n';
import { translationNotice } from '../../../lib/content-translation';
import { useApi } from '../../../lib/use-api';

export default function LessonScreen() {
  const { slug, lecon } = useLocalSearchParams<{ slug: string; lecon: string }>();
  const router = useRouter();
  const { api, status } = useAuth();
  const { t, locale } = useI18n();
  const q = useApi<LessonDetail>(`/learning/courses/${encodeURIComponent(slug)}/lessons/${encodeURIComponent(lecon)}`);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<CompleteLessonResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (q.loading && !q.data) return <Screen><Loading /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorView error={q.error ?? new Error()} onRetry={q.reload} /></Screen>;
  const lesson = q.data;
  const notice = translationNotice(locale, lesson.translation, t.labels.contentTranslation);
  const completed = Boolean(done) || lesson.status === 'completed';
  const next = done?.next ?? lesson.next;

  const complete = async () => {
    setBusy(true);
    setMessage(null);
    try {
      setDone(await api.post<CompleteLessonResult>(`/learning/lessons/${lesson.id}/complete`));
    } catch (e) {
      setMessage(
        e instanceof OfflineError ? t.lesson.offline
          : e instanceof ApiError && e.status === 409 ? t.lesson.previousFirst
            : t.lesson.failed,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: lesson.title }} />
      <OfflineBanner since={q.offlineSince} />
      <Body muted>{lesson.courseTitle} · {lesson.moduleTitle}</Body>
      <Title>{lesson.title}</Title>
      {notice ? <Body muted>{notice}</Body> : null}
      <Row>
        <Badge>{t.labels.lessonType[lesson.type] ?? lesson.type}</Badge>
        {lesson.estMinutes ? <Badge>{t.common.minutes(lesson.estMinutes)}</Badge> : null}
      </Row>
      {lesson.objectives.length > 0 && (
        <Card>
          <Body style={{ fontWeight: '700' }}>{t.lesson.objectives}</Body>
          {lesson.objectives.map((o) => <Body key={o}>• {o}</Body>)}
        </Card>
      )}
      <Markdown source={lesson.contentMd} />

      <Card>
        {completed ? (
          <Body accessibilityLiveRegion="polite">{t.lesson.completed}</Body>
        ) : status !== 'signedIn' ? (
          <Body muted>{t.lesson.signIn}</Body>
        ) : lesson.blockedBy ? (
          <Body>{t.lesson.blockedBy(lesson.blockedBy.title)}</Body>
        ) : (
          <Button title={t.lesson.complete} onPress={() => void complete()} busy={busy} />
        )}
        {message && <Body accessibilityRole="alert">{message}</Body>}
      </Card>
      {next && (
        <Button title={t.lesson.next(next.title)} variant={completed ? 'primary' : 'secondary'} onPress={() => router.replace(`/cours/${lesson.courseSlug}/${next.slug}`)} />
      )}
      {lesson.previous && (
        <Button title={t.lesson.previous(lesson.previous.title)} variant="secondary" onPress={() => router.replace(`/cours/${lesson.courseSlug}/${lesson.previous?.slug}`)} />
      )}
    </Screen>
  );
}
