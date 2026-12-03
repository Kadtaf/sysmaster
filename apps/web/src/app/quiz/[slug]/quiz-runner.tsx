'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { ArrowDown, ArrowUp, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { QUIZ_COMMAND_MAX, type PracticeQuizDto, type QuizAttemptResultDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { cn } from '@/lib/utils';

/** Répondre, faire corriger par le serveur, lire les explications, recommencer. */
export function QuizRunner({ quiz }: { quiz: PracticeQuizDto }) {
  const { data: session } = useSession();
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<QuizAttemptResultDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const byId = new Map(result?.results.map((r) => [r.questionId, r]));

  function toggle(qid: string, cid: string, single: boolean) {
    if (result) return;
    setAnswers((a) => {
      const cur = a[qid] ?? [];
      return { ...a, [qid]: single ? [cid] : cur.includes(cid) ? cur.filter((x) => x !== cid) : [...cur, cid] };
    });
  }

  /** Ordre courant des étapes : celui de l'apprenant, sinon celui (mélangé) reçu du serveur. */
  const orderOf = (q: PracticeQuizDto['questions'][number]) => answers[q.id] ?? q.choices.map((c) => c.id);

  function move(q: PracticeQuizDto['questions'][number], from: number, to: number) {
    if (result || to < 0 || to >= q.choices.length) return;
    const order = [...orderOf(q)];
    [order[from], order[to]] = [order[to], order[from]];
    setAnswers((a) => ({ ...a, [q.id]: order }));
  }

  async function submit() {
    setLoading(true);
    setError(null);
    // Une suite d'étapes laissée telle quelle est aussi une réponse.
    const given = { ...answers };
    for (const q of quiz.questions) if (q.type === 'ordering' && !given[q.id]) given[q.id] = orderOf(q);
    try {
      setResult(await apiRequest<QuizAttemptResultDto>('POST', `/quizzes/${quiz.slug}/attempts`, session?.accessToken, { answers: given }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Correction impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {result && (
        <Card role="status" className={cn('space-y-1', result.passed ? 'border-emerald-300' : 'border-amber-300')}>
          <CardTitle>
            {result.correctCount} / {result.total} bonnes réponses ({result.score} %) {result.passed ? '— réussi' : `— seuil ${quiz.passScore} %`}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Lisez l’explication de chaque question, surtout celles que vous avez manquées.
            {quiz.questions.length < quiz.questionCount
              ? ` Ceci n’était que l’aperçu : le pack complet compte ${quiz.questionCount} questions.`
              : !result.recorded && ' Connectez-vous pour garder une trace de vos essais.'}
          </p>
        </Card>
      )}
      <ol className="space-y-4">
        {quiz.questions.map((q, i) => {
          const r = byId.get(q.id);
          return (
            <li key={q.id}>
              <Card className="space-y-3">
                <p className="flex items-start gap-2 font-medium">
                  {r && (r.correct ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-label="Juste" /> : <XCircle className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-400" aria-label="Faux" />)}
                  <span>{i + 1}. {q.promptMd}</span>
                </p>
                {q.type === 'ordering' && (
                  <>
                    <p className="text-xs text-muted-foreground">Remettez les étapes dans l’ordre où vous les feriez, avec les flèches.</p>
                    <ol className="space-y-1">
                      {orderOf(q).map((cid, j, order) => {
                        const c = q.choices.find((x) => x.id === cid);
                        const good = r ? r.answer[j] === cid : undefined;
                        return (
                          <li key={cid} className={cn('flex items-center gap-2 rounded-md border px-3 py-2 text-sm', good === true && 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950', good === false && 'border-red-300 bg-red-50 dark:bg-red-950')}>
                            <span className="w-5 font-mono text-xs">{j + 1}.</span>
                            <span className="flex-1">{c?.text}</span>
                            {!r && (
                              <>
                                <button type="button" className="rounded p-1 hover:bg-muted disabled:opacity-40" aria-label={`Monter « ${c?.text} »`} disabled={j === 0} onClick={() => move(q, j, j - 1)}>
                                  <ArrowUp className="size-4" aria-hidden />
                                </button>
                                <button type="button" className="rounded p-1 hover:bg-muted disabled:opacity-40" aria-label={`Descendre « ${c?.text} »`} disabled={j === order.length - 1} onClick={() => move(q, j, j + 1)}>
                                  <ArrowDown className="size-4" aria-hidden />
                                </button>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                    {r && !r.correct && (
                      <p className="text-sm">
                        <span className="font-medium">Ordre attendu : </span>
                        {r.answer.map((cid) => q.choices.find((x) => x.id === cid)?.text).join(' → ')}
                      </p>
                    )}
                  </>
                )}
                {q.type === 'command' && (
                  <>
                    <label className="block text-sm">
                      <span className="text-xs text-muted-foreground">Votre commande (elle n’est jamais exécutée)</span>
                      <input
                        value={(answers[q.id] ?? [''])[0]} disabled={!!r} maxLength={QUIZ_COMMAND_MAX} autoComplete="off" autoCapitalize="off" spellCheck={false}
                        onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: [e.target.value] }))}
                        className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
                      />
                    </label>
                    {r && !r.correct && (
                      <p className="text-sm"><span className="font-medium">Réponse attendue : </span><code className="font-mono">{r.answer[0]}</code></p>
                    )}
                  </>
                )}
                {(q.type === 'single' || q.type === 'multiple') && (
                  <>
                    {q.type === 'multiple' && <p className="text-xs text-muted-foreground">Plusieurs réponses possibles.</p>}
                    <ul className="space-y-1">
                      {q.choices.map((c) => {
                        const checked = (answers[q.id] ?? []).includes(c.id);
                        const good = r?.answer.includes(c.id);
                        return (
                          <li key={c.id}>
                            <label className={cn('flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm', r && good && 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950', r && checked && !good && 'border-red-300 bg-red-50 dark:bg-red-950')}>
                              <input type={q.type === 'single' ? 'radio' : 'checkbox'} name={q.id} checked={checked} disabled={!!r} onChange={() => toggle(q.id, c.id, q.type === 'single')} />
                              {c.text}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {r && <p className="rounded-md bg-muted p-3 text-sm"><span className="font-medium">Pourquoi : </span>{r.explanation}</p>}
              </Card>
            </li>
          );
        })}
      </ol>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {result ? (
        <Button variant="outline" onClick={() => { setResult(null); setAnswers({}); }}>Recommencer</Button>
      ) : (
        <Button onClick={() => void submit()} disabled={loading}>
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />} Corriger
        </Button>
      )}
    </div>
  );
}
