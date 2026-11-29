import type { AnalyzeResponse } from '@sysmaster/contracts';
import { useState } from 'react';
import { View } from 'react-native';
import { riskLabel } from '../lib/labels';
import { useTheme } from '../lib/theme';
import { Badge, Body, Button, Card, Code, ProgressBar, Title } from './ui';

const pct = (p: number) => Math.round(p * 100);

function Reasoning({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  if (lines.length === 0) return null;
  return (
    <View style={{ gap: 4 }}>
      <Button title={open ? 'Masquer le raisonnement' : 'Pourquoi ce classement ?'} variant="secondary" onPress={() => setOpen((o) => !o)} />
      {open && lines.map((r) => <Body key={r} muted>• {r}</Body>)}
    </View>
  );
}

export function DiagnosticResult({ result, onConfirm, busy }: {
  result: AnalyzeResponse;
  /** Répondre « oui » à une question de précision : relance l'analyse avec ce symptôme. */
  onConfirm: (symptom: string) => void;
  busy: boolean;
}) {
  const t = useTheme();
  const { extraction } = result;
  return (
    <View style={{ gap: 14 }} accessibilityLiveRegion="polite">
      <Card>
        <Title level={2}>Confiance : {pct(result.confidence)} %</Title>
        <Body>
          Symptômes retenus : {result.detectedSymptoms.map((s) => s.label).join(', ') || 'aucun'}
          {extraction.method === 'ai' ? ' (repérés par l’IA)' : ''}.
        </Body>
        {result.matchedEvidence.length > 0 && (
          <Body>Indices trouvés dans le journal : {result.matchedEvidence.map((e) => e.name).join(', ')}.</Body>
        )}
        {extraction.note && (
          <View style={{ backgroundColor: t.warningBg, borderRadius: 8, padding: 10 }}>
            <Body style={{ color: t.warningText }}>{extraction.note}</Body>
          </View>
        )}
        {extraction.quotes.map((q) => (
          <Body key={q.code}>
            <Body style={{ fontWeight: '700' }}>{q.label}</Body> : « {q.quote} » ({q.source === 'evidence' ? 'journal' : 'votre description'})
          </Body>
        ))}
        {extraction.logFindings.length > 0 && <Body style={{ fontWeight: '700' }}>Lignes du journal relevées</Body>}
        {extraction.logFindings.map((f) => (
          <View key={f.quote} style={{ gap: 4 }}>
            <Code>{f.quote}</Code>
            <Body muted>{f.summary}</Body>
          </View>
        ))}
        {result.clarifyingQuestions.length > 0 && (
          <View style={{ gap: 8, marginTop: 6 }}>
            <Body style={{ fontWeight: '700' }}>Pour affiner, touchez une question si la réponse est « oui » :</Body>
            {result.clarifyingQuestions.map((q) => (
              <Button key={q.symptom} title={q.question} variant="secondary" disabled={busy} onPress={() => onConfirm(q.symptom)} />
            ))}
          </View>
        )}
      </Card>

      {result.hypotheses.map((h, i) => (
        <Card key={h.cause}>
          <Title level={3}>{i + 1}. {h.label}</Title>
          <ProgressBar value={pct(h.probability)} label="Probabilité" />
          <Body>{h.explanation}</Body>
          <Reasoning lines={h.reasoning} />
          {h.actionPlan.length > 0 && <Body style={{ fontWeight: '700', marginTop: 6 }}>Plan d’action</Body>}
          {h.actionPlan.map((s, n) => (
            <View key={s.step} style={{ borderTopWidth: 1, borderTopColor: t.border, paddingTop: 8, gap: 4 }}>
              <Body style={{ fontWeight: '700' }}>{n + 1}. {s.step}</Body>
              <Badge>{riskLabel[s.risk]}</Badge>
              <Body muted>Pourquoi : {s.why}</Body>
            </View>
          ))}
        </Card>
      ))}
      {result.hypotheses.length === 0 && (
        <Card>
          <Body style={{ fontWeight: '700' }}>Aucun symptôme reconnu</Body>
          <Body muted>Sélectionnez des symptômes dans la liste ou reformulez la description.</Body>
        </Card>
      )}
    </View>
  );
}
