import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useAuth } from '../lib/auth/auth-context';
import { config } from '../lib/config';
import type { PushState } from '../lib/push';
import { useI18n } from '../i18n';
import { Body, Button, Title } from './ui';

/** Activer ou couper les notifications push sur ce téléphone (onglet Compte, connecté). */
export function PushSettings() {
  const { push, profile } = useAuth();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { t } = useI18n();

  const load = useCallback(() => {
    if (!profile) return;
    push.state(profile.id).then(setState, () => setState(null));
  }, [push, profile]);
  useEffect(load, [load]);

  const act = (fn: () => Promise<PushState>) => {
    setBusy(true);
    setError(false);
    fn().then(setState, () => setError(true)).finally(() => setBusy(false));
  };

  if (!profile) return null;
  return (
    <View style={{ gap: 10 }}>
      <Title level={2}>{t.push.title}</Title>
      {state && <Body muted accessibilityLiveRegion="polite">{t.push[state]}</Body>}
      {state === 'off' && <Button title={t.push.enable} busy={busy} onPress={() => act(() => push.enable(profile.id))} />}
      {state === 'on' && <Button title={t.push.disable} variant="secondary" busy={busy} onPress={() => act(() => push.disable())} />}
      {state === 'denied' && <Button title={t.push.settings} variant="secondary" onPress={() => void Linking.openSettings()} />}
      {(state === 'on' || state === 'off') && (
        <Button title={t.push.types} variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(`${config.webUrl}/notifications`)} />
      )}
      {error && <Body accessibilityRole="alert">{t.push.failed}</Body>}
    </View>
  );
}
