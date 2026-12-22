import { PLACEMENT_MASTERY, PLACEMENT_TIME_LIMIT_S, type PlacementResultDto, type PlacementSessionDto, type PlacementTopicDto, type Platform } from '@sysmaster/contracts';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PlacementResult } from '../components/placement-result';
import { Body, Button, Card, Choice, ErrorView, Loading, Screen, Title } from '../components/ui';
import { useAuth } from '../lib/auth/auth-context';
import { INTL_LOCALE, useI18n } from '../i18n';
import { answeredCount, levelText, toggleAnswer } from '../lib/placement';
import { useTheme } from '../lib/theme';
import { useApi } from '../lib/use-api';

/** Test de positionnement, comme sur le site : rien n'est gardé hors ligne, la correction se fait sur le serveur. */
export default function Placement() {
  const t = useTheme();
  const { api, status, signIn } = useAuth();
  const { t: m, locale } = useI18n();
  const platformLabel = m.labels.platform;
  const signedIn = status === 'signedIn';
  const topics = useApi<PlacementTopicDto[]>('/placement/topics');
  const mine = useApi<PlacementResultDto[]>(signedIn ? '/placement/mine' : null);
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [test, setTest] = useState<PlacementSessionDto | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<PlacementResultDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const call = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : m.errors.actionFailed);
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (status === 'loading') return <Screen><Loading /></Screen>;
  if (!signedIn) {
    return (
      <Screen>
        <Title>{m.nav.placement}</Title>
        <Body>{m.placement.signInText}</Body>
        <Button title={m.common.signIn} onPress={() => void signIn()} />
      </Screen>
    );
  }

  const chosen = platform ?? topics.data?.[0]?.platform ?? null;
  const start = async () => {
    if (!chosen) return;
    const s = await call(() => api.post<PlacementSessionDto>('/placement', { platform: chosen }));
    if (s) { setTest(s); setAnswers({}); setResult(null); }
  };
  const submit = async () => {
    if (!test) return;
    const r = await call(() => api.post<PlacementResultDto>(`/placement/${test.id}/submit`, { answers }));
    if (r) { setResult(r); setTest(null); mine.reload(); }
  };

  if (test) {
    const deadline = new Date(test.expiresAt).toLocaleTimeString(INTL_LOCALE[locale], { hour: '2-digit', minute: '2-digit' });
    return (
      <Screen>
        <Title>{m.placement.heading(platformLabel[test.platform], test.questions.length)}</Title>
        <Body muted>{m.placement.deadline(deadline)}</Body>
        {test.questions.map((q, i) => (
          <Card key={q.id}>
            <Title level={3}>{`${i + 1}. ${q.promptMd}`}</Title>
            {q.type === 'multiple' && <Body muted>{m.placement.multiple}</Body>}
            <View accessibilityRole={q.type === 'single' ? 'radiogroup' : undefined} style={{ gap: 8 }}>
              {q.choices.map((c) => {
                const on = (answers[q.id] ?? []).includes(c.id);
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setAnswers((a) => toggleAnswer(a, q.id, c.id, q.type === 'single'))}
                    accessibilityRole={q.type === 'single' ? 'radio' : 'checkbox'}
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={c.text}
                    style={{ minHeight: 44, padding: 12, borderRadius: 8, borderWidth: 2, borderColor: on ? t.primary : t.border, backgroundColor: on ? t.primary : 'transparent' }}
                  >
                    <Text style={{ color: on ? t.onPrimary : t.text, fontSize: 16 }}>{c.text}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ))}
        {error && <Body accessibilityRole="alert" style={{ color: t.danger }}>{error}</Body>}
        <Body muted>{m.placement.answered(answeredCount(answers), test.questions.length)}</Body>
        <Button title={m.placement.submit} onPress={() => void submit()} busy={busy} disabled={busy} />
        <Button title={m.placement.abandon} variant="secondary" onPress={() => setTest(null)} disabled={busy} />
      </Screen>
    );
  }

  return (
    <Screen onRefresh={topics.reload} refreshing={topics.loading && Boolean(topics.data)}>
      <Title>{m.nav.placement}</Title>
      <Body muted>{m.placement.intro(Math.round(PLACEMENT_MASTERY * 100), PLACEMENT_TIME_LIMIT_S / 60)}</Body>
      {result && <PlacementResult result={result} />}
      {topics.loading && !topics.data && <Loading />}
      {topics.error && <ErrorView error={topics.error} onRetry={topics.reload} />}
      {topics.data?.length === 0 && <Body muted>{m.placement.noTopic}</Body>}
      {chosen && topics.data && (
        <>
          <Choice
            label={result ? m.placement.another : m.placement.choose}
            options={topics.data.map((d) => ({ value: d.platform, label: platformLabel[d.platform] }))}
            value={chosen}
            onChange={setPlatform}
          />
          {error && <Body accessibilityRole="alert" style={{ color: t.danger }}>{error}</Body>}
          <Button title={m.placement.start} onPress={() => void start()} busy={busy} disabled={busy} />
        </>
      )}
      {!result && (mine.data ?? []).length > 0 && (
        <>
          <Title level={2}>{m.placement.mine}</Title>
          {mine.data!.map((r) => (
            <Body key={r.id}>{m.placement.mineLine(platformLabel[r.platform], levelText(r, m), r.paths[0]?.title ?? null)}</Body>
          ))}
        </>
      )}
    </Screen>
  );
}
