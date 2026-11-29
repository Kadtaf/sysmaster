import type { AssistantAnswer, AssistantStep } from '@sysmaster/contracts';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { View } from 'react-native';
import { agentLabel, sourceTarget } from '../lib/assistant';
import { riskLabel } from '../lib/labels';
import { useTheme } from '../lib/theme';
import { Badge, Body, Button, Card, Code, Row, Title } from './ui';

/**
 * Commande proposée par l'assistant. Règle P-2, appliquée par le service : une commande dangereuse reste
 * masquée tant que l'utilisateur n'a pas confirmé avoir lu ses risques, et n'est copiable que si c'est permis.
 */
function StepCommand({ step }: { step: AssistantStep }) {
  const [shown, setShown] = useState(!step.maskedUntilRisksRead);
  if (!step.command) return null;
  if (!shown) {
    return (
      <View style={{ gap: 8 }}>
        <Body>Cette commande peut endommager le système : {step.riskNote || riskLabel[step.risk].toLowerCase()}.</Body>
        <Button title="J’ai lu les risques, afficher la commande" variant="secondary" onPress={() => setShown(true)} />
      </View>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Code selectable={step.copyAllowed}>{step.command}</Code>
      {step.riskNote ? <Body muted>Risque : {step.riskNote}</Body> : null}
      {step.flaggedBy.length > 0 && <Body muted>Signalée par les garde-fous : {step.flaggedBy.join(', ')}.</Body>}
    </View>
  );
}

function Labelled({ label, children }: { label: string; children: string }) {
  return <Body><Body style={{ fontWeight: '700' }}>{label} : </Body>{children}</Body>;
}

export function AnswerView({ answer, agent, onRate }: {
  answer: AssistantAnswer;
  agent: string | null;
  /** Absent quand la réponse ne peut pas être évaluée (pas d'identifiant de message). */
  onRate?: (rating: 1 | -1) => Promise<void>;
}) {
  const t = useTheme();
  const router = useRouter();
  const [rated, setRated] = useState<1 | -1 | null>(null);
  const [rateError, setRateError] = useState(false);
  const role = agentLabel(agent);

  const rate = (r: 1 | -1) => {
    if (!onRate) return;
    setRateError(false);
    onRate(r).then(() => setRated(r), () => setRateError(true));
  };

  return (
    <Card>
      <Title level={3}>{answer.summary}</Title>
      <Row>
        {role && <Badge>{role}</Badge>}
        {!answer.verified && <Badge>Non vérifiée</Badge>}
      </Row>
      <Body>{answer.explanation}</Body>
      {!answer.verified && (
        <View style={{ backgroundColor: t.warningBg, borderRadius: 8, padding: 10 }}>
          <Body style={{ color: t.warningText }}>
            Cette réponse ne s’appuie sur aucune fiche de la base : vérifiez-la dans la documentation officielle avant d’agir.
          </Body>
        </View>
      )}

      {answer.steps.map((s, i) => (
        <View key={`${i}-${s.title}`} style={{ borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, marginTop: 4, gap: 4 }}>
          <Body style={{ fontWeight: '700' }}>{i + 1}. {s.title}</Body>
          <Badge>{riskLabel[s.risk]}</Badge>
          <Labelled label="Pourquoi">{s.why}</Labelled>
          <Labelled label="Comment">{s.how}</Labelled>
          <Labelled label="Quand">{s.when}</Labelled>
          {s.alternatives.length > 0 && <Labelled label="Alternatives">{s.alternatives.join(' ; ')}</Labelled>}
          <StepCommand step={s} />
        </View>
      ))}

      {answer.checkQuestions.length > 0 && (
        <>
          <Body style={{ fontWeight: '700', marginTop: 6 }}>Pour vérifier que vous avez compris</Body>
          {answer.checkQuestions.map((q) => <Body key={q} muted>• {q}</Body>)}
        </>
      )}

      {answer.sources.length > 0 && <Body style={{ fontWeight: '700', marginTop: 6 }}>Sources</Body>}
      {answer.sources.map((s) => {
        const target = sourceTarget(s);
        const kind = s.kind === 'official_doc' ? 'Doc officielle' : 'Fiche SysMaster';
        const open = target?.kind === 'app'
          ? () => router.navigate(target.route)
          : target?.kind === 'web' ? () => void WebBrowser.openBrowserAsync(target.url) : undefined;
        return (
          <View key={s.ref} style={{ gap: 2 }}>
            <Body
              accessibilityRole={open ? 'link' : undefined}
              onPress={open}
              style={open ? { color: t.primary, textDecorationLine: 'underline' } : undefined}
            >
              [{s.ref}] {kind} : {s.title}
            </Body>
            {s.attribution ? <Body muted style={{ fontSize: 14 }}>{s.attribution}</Body> : null}
          </View>
        );
      })}
      {answer.notes.map((n) => <Body key={n} muted style={{ fontSize: 14 }}>{n}</Body>)}

      {onRate && (
        <View style={{ gap: 6, marginTop: 6 }}>
          <Body muted>Cette réponse vous a-t-elle aidé ?</Body>
          <Row>
            <Button title="Utile" selected={rated === 1} variant={rated === 1 ? 'primary' : 'secondary'} onPress={() => rate(1)} />
            <Button title="Pas utile" selected={rated === -1} variant={rated === -1 ? 'primary' : 'secondary'} onPress={() => rate(-1)} />
          </Row>
          {rateError && <Body accessibilityRole="alert">Avis non enregistré. Réessayez.</Body>}
        </View>
      )}
    </Card>
  );
}
