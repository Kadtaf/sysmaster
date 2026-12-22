import type { DiagnosticFeedbackDto } from '@sysmaster/contracts';
import { useState } from 'react';
import { View } from 'react-native';
import type { ApiClient } from '../lib/api';
import { useI18n } from '../i18n';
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
  const { t } = useI18n();

  if (!signedIn) {
    return (
      <Card>
        <Title level={2}>{t.feedback.title}</Title>
        <Body muted>{t.feedback.signIn}</Body>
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
      setError(failureMessage(e, 'diagnostic', t.errors));
    } finally {
      setBusy(false);
    }
  };

  const options = [
    ...hypotheses.map((h) => ({ value: h.cause, label: t.feedback.yes(h.label) })),
    { value: 'other', label: t.feedback.other },
    { value: 'no', label: t.feedback.no },
  ];
  return (
    <Card>
      <Title level={2}>{t.feedback.title}</Title>
      <Body>{t.feedback.question}</Body>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {options.map((o) => (
          <Button key={o.value} title={o.label} variant={choice === o.value ? 'primary' : 'secondary'} selected={choice === o.value} onPress={() => setChoice(o.value)} />
        ))}
      </View>
      <Button title={saved ? t.feedback.edit : t.feedback.send} onPress={() => void send()} busy={busy} disabled={!choice || choice === saved} />
      {saved && <Body accessibilityLiveRegion="polite">{t.feedback.thanks}</Body>}
      {error && <Body accessibilityRole="alert">{error}</Body>}
    </Card>
  );
}
