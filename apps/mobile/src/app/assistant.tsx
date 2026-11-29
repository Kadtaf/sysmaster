import type { AssistantReplyDto, AssistantTurnDto } from '@sysmaster/contracts';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AnswerView } from '../components/assistant-answer';
import { Body, Button, Card, Choice, ErrorView, Field, Loading, Screen, Title } from '../components/ui';
import { ASSISTANT_TIMEOUT_MS, assistantLevels, assistantPlatforms, failureMessage, turnsFrom, type Turn } from '../lib/assistant';
import { useAuth } from '../lib/auth/auth-context';
import { useTheme } from '../lib/theme';

type Level = (typeof assistantLevels)[number]['value'];
type PlatformChoice = (typeof assistantPlatforms)[number]['value'];

/**
 * Assistant. Les questions et réponses restent sur le serveur (conversations effacées après un an sans
 * nouveau message) : l'application ne les copie pas sur le téléphone.
 */
export default function Assistant() {
  const t = useTheme();
  const { api, status, signIn } = useAuth();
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
        <Title>Assistant</Title>
        <Body>Connectez-vous pour poser une question à l’assistant et retrouver vos conversations.</Body>
        <Button title="Se connecter" onPress={() => void signIn()} />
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
      setError(failureMessage(e, 'assistant'));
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
      <Title>Assistant</Title>
      {turns.length > 0 && <Button title="Nouvelle conversation" variant="secondary" onPress={newConversation} />}
      {loadingTurns && <Loading />}
      {loadError && <ErrorView error={loadError} onRetry={() => setReloadTick((n) => n + 1)} />}

      {turns.map((turn, i) => (
        <View key={turn.messageId ?? `q-${i}`} style={{ gap: 8 }}>
          <View style={{ alignSelf: 'flex-end', maxWidth: '90%', backgroundColor: t.code, borderRadius: 12, padding: 12 }}>
            <Body accessibilityLabel={`Votre question : ${turn.question}`}>{turn.question}</Body>
          </View>
          {turn.reply ? (
            <AnswerView
              answer={turn.reply}
              agent={turn.agent}
              onRate={turn.messageId ? (rating) => api.put(`/assistant/messages/${turn.messageId}/feedback`, { rating }) : undefined}
            />
          ) : (
            <Body muted>Pas de réponse : l’assistant était indisponible. Reposez la question.</Body>
          )}
        </View>
      ))}

      {asking && (
        <Card>
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel="L’assistant prépare sa réponse" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <ActivityIndicator color={t.primary} />
            <Body muted style={{ flex: 1 }}>Recherche dans la base de connaissances, puis vérification par les garde-fous…</Body>
          </View>
        </Card>
      )}

      <Field
        label="Votre question"
        value={question}
        onChangeText={setQuestion}
        multiline
        maxLength={4000}
        placeholder="ex. Mon service nginx ne démarre plus après une mise à jour, comment trouver pourquoi ?"
        hint="Ne collez pas de mots de passe, de clés ni de données personnelles. L’assistant ne lance aucune commande : c’est vous qui décidez."
      />
      <Choice label="Plateforme" options={assistantPlatforms} value={platform} onChange={setPlatform} />
      <Choice label="Niveau" options={assistantLevels} value={level} onChange={setLevel} />
      <Button title="Demander" onPress={() => void ask()} busy={Boolean(asking)} disabled={question.trim().length < 3} />
      {remaining !== null && <Body muted>{remaining} question{remaining > 1 ? 's' : ''} restante{remaining > 1 ? 's' : ''} aujourd’hui</Body>}
      {error && <Body accessibilityRole="alert">{error}</Body>}
    </Screen>
  );
}
