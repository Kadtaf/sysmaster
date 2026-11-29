import type { PlacementResultDto } from '@sysmaster/contracts';
import { useRouter } from 'expo-router';
import { Badge, Body, Card, Row, Title } from './ui';
import { difficultyLabel, platformLabel } from '../lib/labels';
import { levelText, targetText } from '../lib/placement';

/** Résultat d'un test de positionnement : niveau, détail par niveau, parcours et cours conseillés. */
export function PlacementResult({ result }: { result: PlacementResultDto }) {
  const router = useRouter();
  return (
    <>
      <Title level={2}>{`${platformLabel[result.platform]} : ${levelText(result)}`}</Title>
      <Body muted>{`${targetText(result)}. Les corrections ne sont pas affichées : ces questions servent aussi aux examens.`}</Body>
      <Card>
        <Title level={3}>Détail par niveau</Title>
        {result.byLevel.map((l) => (
          <Body key={l.level}>{`${difficultyLabel[l.level]} : ${l.correct} / ${l.total} bonnes réponses`}</Body>
        ))}
      </Card>
      <Title level={3}>Parcours conseillés</Title>
      {result.paths.length === 0 && <Body muted>Pas encore de parcours publié dans ce domaine.</Body>}
      {result.paths.map((p) => (
        <Card key={p.slug} onPress={() => router.navigate(`/parcours/${p.slug}`)} label={`${p.title}, ${difficultyLabel[p.difficulty]}`}>
          <Body style={{ fontWeight: '700' }}>{p.title}</Body>
          <Row><Badge>{difficultyLabel[p.difficulty]}</Badge></Row>
        </Card>
      ))}
      {result.courses.length > 0 && <Title level={3}>Cours du domaine</Title>}
      {result.courses.map((c) => (
        <Card
          key={c.slug}
          onPress={() => router.navigate(`/cours/${c.slug}`)}
          label={[c.title, difficultyLabel[c.difficulty], c.mastered ? 'sans doute déjà maîtrisé' : null].filter(Boolean).join(', ')}
        >
          <Body style={{ fontWeight: '600' }}>{c.title}</Body>
          <Row>
            <Badge>{difficultyLabel[c.difficulty]}</Badge>
            {c.mastered && <Badge>Déjà maîtrisé, à survoler</Badge>}
          </Row>
        </Card>
      ))}
      {result.certifications.length > 0 && (
        <Card>
          <Title level={3}>Certification à viser</Title>
          {result.certifications.map((c) => <Body key={c.code}>{`${c.title} (${difficultyLabel[c.level]})`}</Body>)}
        </Card>
      )}
    </>
  );
}
