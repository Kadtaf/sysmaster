import type { AssistantConversationSummary } from '@sysmaster/contracts';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Body, Button, Card, ErrorView, Loading, Screen, Title } from '../../components/ui';
import { useAuth } from '../../lib/auth/auth-context';
import { useApi } from '../../lib/use-api';

export default function Troubleshoot() {
  const router = useRouter();
  const { status, signIn } = useAuth();
  const signedIn = status === 'signedIn';
  const q = useApi<AssistantConversationSummary[]>(signedIn ? '/assistant/conversations' : null);
  // Au retour sur l'onglet (après une question posée), la liste des conversations est relue.
  const focused = useRef(false);
  const { reload } = q;
  useFocusEffect(useCallback(() => {
    if (focused.current) reload();
    focused.current = true;
  }, [reload]));

  return (
    <Screen onRefresh={signedIn ? q.reload : undefined} refreshing={signedIn && q.loading}>
      <Title>Dépanner</Title>
      <Card onPress={() => router.navigate('/diagnostic')} label="Diagnostic" hint="Classer les causes probables d’une panne Windows">
        <Body style={{ fontWeight: '700' }}>Diagnostic</Body>
        <Body muted>Décrivez la panne : le moteur classe les causes probables, explique pourquoi et propose un plan d’action. Sans compte possible.</Body>
      </Card>
      <Card
        onPress={signedIn ? () => router.navigate('/assistant') : undefined}
        label="Assistant"
        hint={signedIn ? 'Poser une question d’administration système' : undefined}
      >
        <Body style={{ fontWeight: '700' }}>Assistant</Body>
        <Body muted>Posez une question d’administration système : la réponse explique pourquoi, comment et quand agir, avec les risques et ses sources.</Body>
        {!signedIn && <Button title="Se connecter pour poser une question" onPress={() => void signIn()} />}
      </Card>

      {signedIn && (
        <>
          <Title level={2}>Mes conversations</Title>
          {q.loading && !q.data && <Loading />}
          {q.error && <ErrorView error={q.error} onRetry={q.reload} />}
          {q.data?.length === 0 && <Body muted>Aucune conversation pour l’instant.</Body>}
          {q.data?.map((c) => (
            <Card key={c.id} onPress={() => router.navigate({ pathname: '/assistant', params: { id: c.id } })} label={c.title}>
              <Body numberOfLines={2}>{c.title}</Body>
              <Body muted>{new Date(c.createdAt).toLocaleDateString('fr-FR', { dateStyle: 'medium' })}</Body>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
