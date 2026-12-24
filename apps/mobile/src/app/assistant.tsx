import type { AssistantReplyDto, AssistantTurnDto } from '@sysmaster/contracts';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AnswerView } from '../components/assistant-answer';
import { Body, Button, Card, Choice, ErrorView, Field, Loading, Screen, Title } from '../components/ui';
import { useI18n } from '../i18n';
import { ASSISTANT_LEVELS, ASSISTANT_PLATFORMS, ASSISTANT_TIMEOUT_MS, assistantLevels, assistantPlatforms, failureMessage, turnsFrom, type Turn } from '../lib/assistant';
import { useAuth } from '../lib/auth/auth-context';
import { useTheme } from '../lib/theme';

type Level = (typeof ASSISTANT_LEVELS)[number];
type PlatformChoice = (typeof ASSISTANT_PLATFORMS)[number];

/**
 * Assistant. Les questions et réponses restent sur le serveur (conversations effacées après un an sans
 * nouveau message) : l'application ne les copie pas sur le téléphone.
 */
export default function Assistant() {
  const t = useTheme();
  const { api, status, signIn } = useAuth();
  const { t: m } = useI18n();
  const params = useLocalSearchParams<{ id?: string }>();
  const [conversationId, setConversationId] = useState<string | undefined>(params.id);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [loadingTurns, setLoadingTurns] = useState(Boolean(params.id));
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [platform, setPlatform] = useState<PlatformChoice>('');
  const [level, setLevel] = useState<Level>('beginner');
  const [remaining, setRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!params.id || status !== 'signedIn') return;
    let live = true;
    setLoadingTurns(true);
    setLoadError(null);
    api.get<AssistantTurnDto[]>(`/assistant/conversations/${encodeURIComponent(params.id)}`).then(
      (r) => { if (live) { setTurns(turnsFrom(r.data)); setConversationId(params.id); setLoadingTurns(false); } },
      (e: Error) => { if (live) { setLoadError(e); setLoadingTurns(false); } },
    );
    return () => { live = false; };
  }, [api, params.id, status, reloadTick]);

  if (status === 'loading') return <Screen><Loading /></Screen>;
  if (status !== 'signedIn') {
    return (
      <Screen>
        <Title>{m.assistant.title}</Title>
        <Body>{m.assistant.signInText}</Body>
        <Button title={m.common.signIn} onPress={() => void signIn()} />
      </Screen>
    );
  }

  const ask = async () => {
    const asked = question.trim();
    if (asked.length < 3 || asking) return;
    setAsking(asked);
    setError(null);
    try {
      const res = await api.post<AssistantReplyDto>(
        '/assistant/ask',
        { question: asked, level, platform: platform || undefined, conversationId },
        { timeoutMs: ASSISTANT_TIMEOUT_MS },
      );
      setTurns((all) => [...all, { messageId: res.messageId, question: asked, reply: res.answer, agent: res.agent }]);
      setRemaining(res.remainingToday);
      setQuestion('');
      if (!conversationId) setConversationId(res.conversationId);
    } catch (e) {
      setError(failureMessage(e, 'assistant', m.errors));
    } finally {
      setAsking(null);
    }
  };

  const newConversation = () => {
    setConversationId(undefined);
    setTurns([]);
    setError(null);
  };

  return (
    <Screen>
      <Title>{m.assistant.title}</Title>
      {m.assistant.sourcesTranslated ? <Body muted>{m.assistant.sourcesTranslated}</Body> : null}
      {turns.length > 0 && <Button title={m.assistant.newConversation} variant="secondary" onPress={newConversation} />}
      {loadingTurns && <Loading />}
      {loadError && <ErrorView error={loadError} onRetry={() => setReloadTick((n) => n + 1)} />}

      {turns.map((turn, i) => (
        <View key={turn.messageId ?? `q-${i}`} style={{ gap: 8 }}>
          <View style={{ alignSelf: 'flex-end', maxWidth: '90%', backgroundColor: t.code, borderRadius: 12, padding: 12 }}>
            <Body accessibilityLabel={m.assistant.yourQuestion(turn.question)}>{turn.question}</Body>
          </View>
          {turn.reply ? (
            <AnswerView
              answer={turn.reply}
              agent={turn.agent}
              onRate={turn.messageId ? (rating) => api.put(`/assistant/messages/${turn.messageId}/feedback`, { rating }) : undefined}
            />
          ) : (
            <Body muted>{m.assistant.noReply}</Body>
          )}
        </View>
      ))}

      {asking && (
        <Card>
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel={m.assistant.preparing} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <ActivityIndicator color={t.primary} />
            <Body muted style={{ flex: 1 }}>{m.assistant.searching}</Body>
          </View>
        </Card>
      )}

      <Field
        label={m.assistant.question}
        value={question}
        onChangeText={setQuestion}
        multiline
        maxLength={4000}
        placeholder={m.assistant.placeholder}
        hint={m.assistant.questionHint}
      />
      <Choice label={m.assistant.platform} options={assistantPlatforms(m.assistant)} value={platform} onChange={setPlatform} />
      <Choice label={m.assistant.level} options={assistantLevels(m.assistant)} value={level} onChange={setLevel} />
      <Button title={m.assistant.ask} onPress={() => void ask()} busy={Boolean(asking)} disabled={question.trim().length < 3} />
      {remaining !== null && <Body muted>{m.assistant.remaining(remaining)}</Body>}
      {error && <Body accessibilityRole="alert">{error}</Body>}
    </Screen>
  );
}
