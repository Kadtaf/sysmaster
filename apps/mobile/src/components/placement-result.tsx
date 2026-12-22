import type { PlacementResultDto } from '@sysmaster/contracts';
import { useRouter } from 'expo-router';
import { Badge, Body, Card, Row, Title } from './ui';
import { useI18n } from '../i18n';
import { levelText, targetText } from '../lib/placement';

/** Résultat d'un test de positionnement : niveau, détail par niveau, parcours et cours conseillés. */
export function PlacementResult({ result }: { result: PlacementResultDto }) {
  const router = useRouter();
  const { t } = useI18n();
  const difficultyLabel = t.labels.difficulty;
  return (
    <>
      <Title level={2}>{`${t.labels.platform[result.platform]}${t.common.colon}${levelText(result, t)}`}</Title>
      <Body muted>{t.placement.resultNote(targetText(result, t))}</Body>
      <Card>
        <Title level={3}>{t.placement.byLevel}</Title>
        {result.byLevel.map((l) => (
          <Body key={l.level}>{t.placement.byLevelLine(difficultyLabel[l.level], l.correct, l.total)}</Body>
        ))}
      </Card>
      <Title level={3}>{t.placement.paths}</Title>
      {result.paths.length === 0 && <Body muted>{t.placement.noPath}</Body>}
      {result.paths.map((p) => (
        <Card key={p.slug} onPress={() => router.navigate(`/parcours/${p.slug}`)} label={`${p.title}, ${difficultyLabel[p.difficulty]}`}>
          <Body style={{ fontWeight: '700' }}>{p.title}</Body>
          <Row><Badge>{difficultyLabel[p.difficulty]}</Badge></Row>
        </Card>
      ))}
      {result.courses.length > 0 && <Title level={3}>{t.placement.courses}</Title>}
      {result.courses.map((c) => (
        <Card
          key={c.slug}
          onPress={() => router.navigate(`/cours/${c.slug}`)}
          label={[c.title, difficultyLabel[c.difficulty], c.mastered ? t.placement.masteredLower : null].filter(Boolean).join(', ')}
        >
          <Body style={{ fontWeight: '600' }}>{c.title}</Body>
          <Row>
            <Badge>{difficultyLabel[c.difficulty]}</Badge>
            {c.mastered && <Badge>{t.placement.mastered}</Badge>}
          </Row>
        </Card>
      ))}
      {result.certifications.length > 0 && (
        <Card>
          <Title level={3}>{t.placement.certification}</Title>
          {result.certifications.map((c) => <Body key={c.code}>{`${c.title} (${difficultyLabel[c.level]})`}</Body>)}
        </Card>
      )}
    </>
  );
}
