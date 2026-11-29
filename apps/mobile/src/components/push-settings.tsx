import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useAuth } from '../lib/auth/auth-context';
import { config } from '../lib/config';
import type { PushState } from '../lib/push';
import { Body, Button, Title } from './ui';

const TEXT: Record<PushState, string> = {
  unavailable: 'Cette version de l’application ne peut pas recevoir de notifications. Elles arriveront avec la version publiée sur les stores.',
  closed: 'Les notifications sur téléphone ne sont pas encore ouvertes sur SysMaster. Vous les retrouvez dans l’application et sur le site.',
  denied: 'Les notifications de SysMaster sont coupées dans les réglages du téléphone.',
  off: 'Recevez sur ce téléphone les réponses à vos sujets, les demandes de mentorat et vos certifications. Seul le titre s’affiche (« Nouvelle réponse à votre sujet ») : le détail reste dans l’application.',
  on: 'Ce téléphone reçoit vos notifications. Seul le titre s’affiche ; chaque type se règle sur le site.',
};

/** Activer ou couper les notifications push sur ce téléphone (onglet Compte, connecté). */
export function PushSettings() {
  const { push, profile } = useAuth();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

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
      <Title level={2}>Notifications sur ce téléphone</Title>
      {state && <Body muted accessibilityLiveRegion="polite">{TEXT[state]}</Body>}
      {state === 'off' && <Button title="Activer les notifications" busy={busy} onPress={() => act(() => push.enable(profile.id))} />}
      {state === 'on' && <Button title="Couper les notifications" variant="secondary" busy={busy} onPress={() => act(() => push.disable())} />}
      {state === 'denied' && <Button title="Ouvrir les réglages du téléphone" variant="secondary" onPress={() => void Linking.openSettings()} />}
      {(state === 'on' || state === 'off') && (
        <Button title="Choisir les types de notifications" variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(`${config.webUrl}/notifications`)} />
      )}
      {error && <Body accessibilityRole="alert">L’opération n’a pas abouti. Vérifiez votre connexion et réessayez.</Body>}
    </View>
  );
}
