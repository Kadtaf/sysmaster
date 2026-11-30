import { PLACEMENT_MASTERY, PLACEMENT_TIME_LIMIT_S, type PlacementResultDto, type PlacementSessionDto, type PlacementTopicDto, type Platform } from '@sysmaster/contracts';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PlacementResult } from '../components/placement-result';
import { Body, Button, Card, Choice, ErrorView, Loading, Screen, Title } from '../components/ui';
import { useAuth } from '../lib/auth/auth-context';
import { platformLabel } from '../lib/labels';
import { answeredCount, levelText, toggleAnswer } from '../lib/placement';
import { useTheme } from '../lib/theme';
import { useApi } from '../lib/use-api';

/** Test de positionnement, comme sur le site : rien n'est gardé hors ligne, la correction se fait sur le serveur. */
export default function Placement() {
  const t = useTheme();
  const { api, status, signIn } = useAuth();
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
      setError(e instanceof Error ? e.message : 'Action impossible pour le moment.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (status === 'loading') return <Screen><Loading /></Screen>;
  if (!signedIn) {
    return (
      <Screen>
        <Title>Test de positionnement</Title>
        <Body>Connectez-vous pour passer le test : le résultat personnalise votre tableau de bord.</Body>
        <Button title="Se connecter" onPress={() => void signIn()} />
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
    const deadline = new Date(test.expiresAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return (
      <Screen>
        <Title>{`${platformLabel[test.platform]} : ${test.questions.length} questions`}</Title>
        <Body muted>{`À rendre avant ${deadline}. Si vous ne savez pas, laissez la question vide plutôt que de deviner.`}</Body>
        {test.questions.map((q, i) => (
          <Card key={q.id}>
            <Title level={3}>{`${i + 1}. ${q.promptMd}`}</Title>
            {q.type === 'multiple' && <Body muted>Plusieurs réponses possibles.</Body>}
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
        <Body muted>{`${answeredCount(answers)} / ${test.questions.length} répondues`}</Body>
        <Button title="Voir mon niveau" onPress={() => void submit()} busy={busy} disabled={busy} />
        <Button title="Abandonner" variant="secondary" onPress={() => setTest(null)} disabled={busy} />
      </Screen>
    );
  }

  return (
    <Screen onRefresh={topics.reload} refreshing={topics.loading && Boolean(topics.data)}>
      <Title>Test de positionnement</Title>
      <Body muted>
        {`Quelques questions de difficulté croissante pour estimer votre niveau dans un domaine. Un niveau est acquis à partir de ${Math.round(PLACEMENT_MASTERY * 100)} % de bonnes réponses ; vous avez ${PLACEMENT_TIME_LIMIT_S / 60} minutes. Rien n’est noté ni montré aux autres.`}
      </Body>
      {result && <PlacementResult result={result} />}
      {topics.loading && !topics.data && <Loading />}
      {topics.error && <ErrorView error={topics.error} onRetry={topics.reload} />}
      {topics.data?.length === 0 && <Body muted>Aucun domaine n’a encore assez de questions relues pour un test.</Body>}
      {chosen && topics.data && (
        <>
          <Choice
            label={result ? 'Tester un autre domaine' : 'Choisir un domaine'}
            options={topics.data.map((d) => ({ value: d.platform, label: platformLabel[d.platform] }))}
            value={chosen}
            onChange={setPlatform}
          />
          {error && <Body accessibilityRole="alert" style={{ color: t.danger }}>{error}</Body>}
          <Button title="Commencer le test" onPress={() => void start()} busy={busy} disabled={busy} />
        </>
      )}
      {!result && (mine.data ?? []).length > 0 && (
        <>
          <Title level={2}>Mes derniers résultats</Title>
          {mine.data!.map((r) => (
            <Body key={r.id}>{`${platformLabel[r.platform]} : ${levelText(r)}${r.paths[0] ? `, parcours conseillé : ${r.paths[0].title}` : ''}`}</Body>
          ))}
        </>
      )}
    </Screen>
  );
}
