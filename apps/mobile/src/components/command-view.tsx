import type { CommandDetail } from '@sysmaster/contracts';
import { useState } from 'react';
import { View } from 'react-native';
import { useI18n } from '../i18n';
import { Badge, Body, Button, Card, Code, Row, Title } from './ui';

/**
 * Fiche commande. Règle P-2 : une commande dangereuse reste masquée tant que l'utilisateur n'a pas
 * confirmé avoir lu ses risques ; le texte n'est sélectionnable (donc copiable) que si la fiche l'autorise.
 */
export function CommandView({ command }: { command: CommandDetail }) {
  const [risksRead, setRisksRead] = useState(!command.maskedUntilRisksRead);
  const { t, locale } = useI18n();
  const notice =
    locale === 'fr' ? '' : !command.translation ? t.command.notTranslated : command.translation.outdated ? t.command.translationOutdated : command.translation.reviewed ? '' : t.command.translatedUnreviewed;
  return (
    <View style={{ gap: 14 }}>
      <Title>{command.name}</Title>
      <Row>
        <Badge>{t.labels.platform[command.platform] ?? command.platform}</Badge>
        <Badge>{t.labels.difficulty[command.difficulty]}</Badge>
        <Badge>{t.labels.risk[command.riskLevel]}</Badge>
        {command.requiresAdmin && <Badge>{t.command.admin}</Badge>}
      </Row>
      <Body>{command.summary}</Body>
      {notice ? <Body muted>{notice}</Body> : null}

      <Title level={2}>{t.command.why}</Title>
      <Body>{command.why}</Body>
      <Title level={2}>{t.command.when}</Title>
      <Body>{command.whenToUse}</Body>

      {command.risks.length > 0 && (
        <>
          <Title level={2}>{t.command.risks}</Title>
          {command.risks.map((r) => (
            <Card key={r.text}>
              <Body style={{ fontWeight: '700' }}>{t.labels.risk[r.level]}</Body>
              <Body>{r.text}</Body>
            </Card>
          ))}
        </>
      )}

      {risksRead ? (
        <>
          <Title level={2}>{t.command.syntax}</Title>
          <Code selectable={command.copyAllowed}>{command.syntax}</Code>
          {command.examples.length > 0 && <Title level={2}>{t.command.examples}</Title>}
          {command.examples.map((e) => (
            <Card key={e.title}>
              <Body style={{ fontWeight: '700' }}>{e.title}</Body>
              <Code selectable={command.copyAllowed}>{e.code}</Code>
              <Body muted>{e.explanation}</Body>
            </Card>
          ))}
        </>
      ) : (
        <Card>
          <Body>{t.command.dangerous}</Body>
          <Button title={t.command.showCommand} onPress={() => setRisksRead(true)} />
        </Card>
      )}

      {command.commonErrors.length > 0 && <Title level={2}>{t.command.commonErrors}</Title>}
      {command.commonErrors.map((e) => (
        <Card key={e.error}>
          <Body style={{ fontWeight: '700' }}>{e.error}</Body>
          <Body>{t.command.cause(e.cause)}</Body>
          <Body>{t.command.fix(e.fix)}</Body>
        </Card>
      ))}

      {command.bestPractices.length > 0 && <Title level={2}>{t.command.bestPractices}</Title>}
      {command.bestPractices.map((p) => <Body key={p}>• {p}</Body>)}

      {command.sources.length > 0 && <Title level={2}>{t.command.sources}</Title>}
      {command.sources.map((s) => <Body key={s.url} muted>{s.publisher} · {s.title}</Body>)}
    </View>
  );
}
