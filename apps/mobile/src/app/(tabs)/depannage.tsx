import type { AssistantConversationSummary } from '@sysmaster/contracts';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Body, Button, Card, ErrorView, Loading, Screen, Title } from '../../components/ui';
import { INTL_LOCALE, useI18n } from '../../i18n';
import { useAuth } from '../../lib/auth/auth-context';
import { useApi } from '../../lib/use-api';

export default function Troubleshoot() {
  const router = useRouter();
  const { status, signIn } = useAuth();
  const { t, locale } = useI18n();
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
      <Title>{t.troubleshoot.title}</Title>
      <Card onPress={() => router.navigate('/diagnostic')} label={t.diagnostic.title} hint={t.troubleshoot.diagnosticHint}>
        <Body style={{ fontWeight: '700' }}>{t.diagnostic.title}</Body>
        <Body muted>{t.troubleshoot.diagnosticText}</Body>
      </Card>
      <Card
        onPress={signedIn ? () => router.navigate('/assistant') : undefined}
        label={t.assistant.title}
        hint={signedIn ? t.troubleshoot.assistantHint : undefined}
      >
        <Body style={{ fontWeight: '700' }}>{t.assistant.title}</Body>
        <Body muted>{t.troubleshoot.assistantText}</Body>
        {!signedIn && <Button title={t.troubleshoot.signInToAsk} onPress={() => void signIn()} />}
      </Card>

      {signedIn && (
        <>
          <Title level={2}>{t.troubleshoot.conversations}</Title>
          {q.loading && !q.data && <Loading />}
          {q.error && <ErrorView error={q.error} onRetry={q.reload} />}
          {q.data?.length === 0 && <Body muted>{t.troubleshoot.noConversations}</Body>}
          {q.data?.map((c) => (
            <Card key={c.id} onPress={() => router.navigate({ pathname: '/assistant', params: { id: c.id } })} label={c.title}>
              <Body numberOfLines={2}>{c.title}</Body>
              <Body muted>{new Date(c.createdAt).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'medium' })}</Body>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
