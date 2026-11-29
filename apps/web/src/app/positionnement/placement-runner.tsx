'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import type { Platform, PlacementResultDto, PlacementSessionDto, PlacementTopicDto } from '@sysmaster/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { difficultyLabel, platformLabel } from '@/lib/labels';

function levelText(r: PlacementResultDto): string {
  return r.level ? `niveau ${difficultyLabel[r.level].toLowerCase()} acquis` : 'on commence par les bases';
}

/** Choisir un domaine, répondre, lire le niveau estimé et les recommandations. */
export function PlacementRunner({ topics, previous }: { topics: PlacementTopicDto[]; previous: PlacementResultDto[] }) {
  const { data: session } = useSession();
  const [platform, setPlatform] = useState<Platform>(topics[0]!.platform);
  const [test, setTest] = useState<PlacementSessionDto | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<PlacementResultDto | null>(null);
  const [history, setHistory] = useState(previous);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const questionsRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => { if (result) resultRef.current?.focus(); }, [result]);
  useEffect(() => { if (test) questionsRef.current?.focus(); }, [test]);

  async function call<T>(fn: () => Promise<T>): Promise<T | null> {
    setLoading(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action impossible pour le moment');
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function start() {
    const t = await call(() => apiRequest<PlacementSessionDto>('POST', '/placement', session?.accessToken, { platform }));
    if (t) { setTest(t); setAnswers({}); setResult(null); }
  }

  async function submit() {
    if (!test) return;
    const r = await call(() => apiRequest<PlacementResultDto>('POST', `/placement/${test.id}/submit`, session?.accessToken, { answers }));
    if (r) {
      setResult(r);
      setTest(null);
      setHistory((h) => [r, ...h.filter((x) => x.platform !== r.platform)]);
    }
  }

  function toggle(qid: string, cid: string, single: boolean) {
    setAnswers((a) => {
      const cur = a[qid] ?? [];
      return { ...a, [qid]: single ? [cid] : cur.includes(cid) ? cur.filter((x) => x !== cid) : [...cur, cid] };
    });
  }

  if (test) {
    const answered = test.questions.filter((q) => (answers[q.id] ?? []).length > 0).length;
    const deadline = new Date(test.expiresAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 ref={questionsRef} tabIndex={-1} className="text-xl font-semibold focus:outline-none">
            {platformLabel[test.platform]} : {test.questions.length} questions
          </h2>
          <p className="text-sm text-muted-foreground">
            À rendre avant {deadline}. Une question sans réponse compte comme fausse : si vous ne savez pas, laissez-la vide plutôt que de deviner.
          </p>
        </div>
        <ol className="space-y-4">
          {test.questions.map((q, i) => (
            <li key={q.id}>
              <Card className="space-y-3">
                <fieldset className="space-y-3">
                  <legend className="font-medium">{i + 1}. {q.promptMd}</legend>
                  {q.type === 'multiple' && <p className="text-xs text-muted-foreground">Plusieurs réponses possibles.</p>}
                  <ul className="space-y-1">
                    {q.choices.map((c) => (
                      <li key={c.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                          <input
                            type={q.type === 'single' ? 'radio' : 'checkbox'}
                            name={q.id}
                            checked={(answers[q.id] ?? []).includes(c.id)}
                            onChange={() => toggle(q.id, c.id, q.type === 'single')}
                          />
                          {c.text}
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              </Card>
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void submit()} disabled={loading}>
            {loading && <Loader2 className="size-4 animate-spin" aria-hidden />} Voir mon niveau
          </Button>
          <Button variant="outline" onClick={() => setTest(null)} disabled={loading}>Abandonner</Button>
          <span className="text-sm text-muted-foreground">{answered} / {test.questions.length} répondues</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {result && (
        <section aria-labelledby="placement-result" className="space-y-4">
          <h2 id="placement-result" ref={resultRef} tabIndex={-1} className="text-xl font-semibold focus:outline-none">
            {platformLabel[result.platform]} : {levelText(result)}
          </h2>
          <Card>
            <CardTitle>Détail par niveau</CardTitle>
            <ul className="mt-2 space-y-1 text-sm">
              {result.byLevel.map((l) => (
                <li key={l.level}>{difficultyLabel[l.level]} : {l.correct} / {l.total} bonnes réponses</li>
              ))}
            </ul>
            <CardDescription className="mt-2">
              Les corrections ne sont pas affichées : ces questions servent aussi aux examens de certification.
            </CardDescription>
          </Card>
          <Card>
            <CardTitle>Parcours conseillés (niveau {difficultyLabel[result.target].toLowerCase()})</CardTitle>
            {result.paths.length === 0 ? (
              <CardDescription className="mt-2">Pas encore de parcours publié dans ce domaine.</CardDescription>
            ) : (
              <ul className="mt-2 space-y-1">
                {result.paths.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/parcours/${p.slug}`} className="link">{p.title}</Link>{' '}
                    <Badge>{difficultyLabel[p.difficulty]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {result.courses.length > 0 && (
            <Card>
              <CardTitle>Cours du domaine</CardTitle>
              <ul className="mt-2 space-y-1">
                {result.courses.map((c) => (
                  <li key={c.slug} className="flex flex-wrap items-center gap-2">
                    {c.mastered && <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />}
                    <Link href={`/cours/${c.slug}`} className="link">{c.title}</Link>
                    <Badge>{difficultyLabel[c.difficulty]}</Badge>
                    {c.mastered && <span className="text-xs text-muted-foreground">sans doute déjà maîtrisé, à survoler</span>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {result.certifications.length > 0 && (
            <Card>
              <CardTitle>Certification à viser</CardTitle>
              <ul className="mt-2 space-y-1">
                {result.certifications.map((c) => (
                  <li key={c.code}>
                    <Link href={`/certifications/${c.code}`} className="link">{c.title}</Link>{' '}
                    <Badge>{difficultyLabel[c.level]}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      )}

      <section aria-labelledby="placement-start" className="space-y-3">
        <h2 id="placement-start" className="text-xl font-semibold">{result ? 'Tester un autre domaine' : 'Choisir un domaine'}</h2>
        <fieldset>
          <legend className="sr-only">Domaine du test</legend>
          <div className="flex flex-wrap gap-2">
            {topics.map((t) => (
              <label key={t.platform} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <input type="radio" name="platform" value={t.platform} checked={platform === t.platform} onChange={() => setPlatform(t.platform)} />
                {platformLabel[t.platform]}
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <Button onClick={() => void start()} disabled={loading}>
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />} Commencer le test
        </Button>
      </section>

      {history.length > 0 && (
        <section aria-labelledby="placement-history" className="space-y-2">
          <h2 id="placement-history" className="text-xl font-semibold">Mes derniers résultats</h2>
          <ul className="space-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                {platformLabel[h.platform]} : {levelText(h)}, le {new Date(h.submittedAt).toLocaleDateString('fr-FR')}
                {h.paths[0] && <> · parcours conseillé : <Link href={`/parcours/${h.paths[0].slug}`} className="link">{h.paths[0].title}</Link></>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
