import type { DiagnosticFeedbackDto } from '@sysmaster/contracts';
import { useState } from 'react';
import { View } from 'react-native';
import type { ApiClient } from '../lib/api';
import { failureMessage } from '../lib/assistant';
import { Body, Button, Card, Title } from './ui';

type Choice = string; // code de cause, « other » ou « no »

/**
 * « Une de ces pistes a-t-elle résolu le problème ? » : le retour aide les relecteurs à recalibrer
 * le moteur (rien n'est ajusté automatiquement). Modifiable pendant 30 jours sur le site.
 */
export function SessionFeedback({ api, signedIn, sessionId, hypotheses }: {
  api: ApiClient;
  signedIn: boolean;
  sessionId: string;
  hypotheses: { cause: string; label: string }[];
}) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [saved, setSaved] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <Card>
        <Title level={2}>Après avoir essayé</Title>
        <Body muted>Connectez-vous pour dire quelle piste a résolu le problème : ces retours aident à améliorer le moteur.</Body>
      </Card>
    );
  }

  const send = async () => {
    if (!choice) return;
    setBusy(true);
    setError(null);
    try {
      await api.post<DiagnosticFeedbackDto>(`/diagnostic/sessions/${sessionId}/feedback`, {
        resolved: choice !== 'no',
        causeCode: choice === 'no' || choice === 'other' ? null : choice,
      });
      setSaved(choice);
    } catch (e) {
      setError(failureMessage(e, 'diagnostic'));
    } finally {
      setBusy(false);
    }
  };

  const options = [
    ...hypotheses.map((h) => ({ value: h.cause, label: `Oui, c’était « ${h.label} »` })),
    { value: 'other', label: 'Oui, mais la cause était autre' },
    { value: 'no', label: 'Non, pas encore résolu' },
  ];
  return (
    <Card>
      <Title level={2}>Après avoir essayé</Title>
      <Body>Une de ces pistes a-t-elle résolu le problème ?</Body>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {options.map((o) => (
          <Button key={o.value} title={o.label} variant={choice === o.value ? 'primary' : 'secondary'} selected={choice === o.value} onPress={() => setChoice(o.value)} />
        ))}
      </View>
      <Button title={saved ? 'Modifier mon retour' : 'Envoyer mon retour'} onPress={() => void send()} busy={busy} disabled={!choice || choice === saved} />
      {saved && <Body accessibilityLiveRegion="polite">Merci, retour enregistré.</Body>}
      {error && <Body accessibilityRole="alert">{error}</Body>}
    </Card>
  );
}
