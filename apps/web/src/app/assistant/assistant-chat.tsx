'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { AlertTriangle, BookOpen, Loader2, MessageSquarePlus, Search, ThumbsDown, ThumbsUp } from 'lucide-react';
import {
  ASSISTANT_LEVELS,
  type AssistantAnswer,
  type AssistantConversationSummary,
  type AssistantStreamEvent,
  type AssistantTurnDto,
} from '@sysmaster/contracts';
import { CommandReveal } from '@/components/command-reveal';
import { RiskBadge } from '@/components/risk-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { publicApiBase } from '@/lib/api-base';
import { ApiError, apiPut, apiStream } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

const PLATFORM_CHOICES = ['linux', 'windows', 'macos', 'network', 'docker', 'kubernetes', 'postgresql'] as const;

interface Turn { messageId: string | null; question: string; reply: AssistantAnswer | null; agent: string | null }

/** Réponse en cours de génération : texte seulement, les étapes arrivent avec la réponse validée. */
interface Pending {
  question: string;
  agent: string | null;
  consulted: { ref: number; title: string }[];
  summary: string;
  explanation: string;
}

export function AssistantChat({ conversations: initial }: { conversations: AssistantConversationSummary[] }) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.assistant;
  const token = session?.accessToken;
  const [conversations, setConversations] = useState(initial);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [platform, setPlatform] = useState('');
  const [level, setLevel] = useState<(typeof ASSISTANT_LEVELS)[number]>('beginner');
  const [remaining, setRemaining] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(id: string) {
    setError(null);
    const res = await fetch(`${publicApiBase}/assistant/conversations/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return setError(t.notFound);
    const body = (await res.json()) as AssistantTurnDto[];
    setConversationId(id);
    setTurns(body.map((b) => ({ messageId: b.reply ? b.messageId : null, question: b.question, reply: b.reply, agent: b.agent })));
  }

  async function ask() {
    setLoading(true);
    setError(null);
    const asked = question;
    setPending({ question: asked, agent: null, consulted: [], summary: '', explanation: '' });
    try {
      await apiStream<AssistantStreamEvent>('/assistant/ask/stream', token, {
        question: asked, level, platform: platform || undefined, conversationId,
      }, (e) => {
        switch (e.event) {
          case 'meta':
            setPending((p) => p && { ...p, agent: e.data.agent, consulted: e.data.consulted });
            break;
          case 'delta':
            setPending((p) => p && { ...p, [e.data.field]: p[e.data.field] + e.data.text });
            break;
          case 'reply': {
            const res = e.data;
            setTurns((prev) => [...prev, { messageId: res.messageId, question: asked, reply: res.answer, agent: res.agent }]);
            setRemaining(res.remainingToday);
            setQuestion('');
            if (!conversationId) {
              setConversationId(res.conversationId);
              setConversations((c) => [{ id: res.conversationId, title: asked.slice(0, 80), createdAt: new Date().toISOString() }, ...c]);
            }
            break;
          }
          case 'error':
            throw new ApiError(e.data.status, { message: e.data.message });
        }
      });
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : t.unknownError);
    } finally {
      setPending(null);
      setLoading(false);
    }
  }

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_3fr]">
      <aside className="space-y-2">
        <Button variant="outline" size="sm" onClick={() => { setConversationId(undefined); setTurns([]); }}>
          <MessageSquarePlus className="size-4" aria-hidden /> {t.newConversation}
        </Button>
        <ul className="space-y-1 text-sm">
          {conversations.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => void open(c.id)}
                className={`w-full truncate rounded-md px-2 py-1 text-left hover:bg-muted ${c.id === conversationId ? 'bg-muted font-medium' : ''}`}
              >
                {c.title}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="space-y-6">
        <div aria-live="polite" className="space-y-6">
          {turns.map((turn, i) => (
            <div key={turn.messageId ?? `q-${i}`} className="space-y-3">
              <p className="ml-auto max-w-xl rounded-lg bg-primary/10 p-3 text-sm">{turn.question}</p>
              {turn.reply ? (
                <AnswerView answer={turn.reply} agent={turn.agent} messageId={turn.messageId} token={token} />
              ) : (
                <p className="text-sm text-muted-foreground">{t.noReply}</p>
              )}
            </div>
          ))}
          {pending && <PendingView pending={pending} />}
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <label htmlFor="question" className="text-sm font-medium">{t.question}</label>
          <textarea
            id="question"
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t.placeholder}
            className="w-full rounded-md border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              {t.platform}
              <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="rounded-md border bg-card px-2 py-1">
                <option value="">{t.anyPlatform}</option>
                {PLATFORM_CHOICES.map((v) => <option key={v} value={v}>{all.labels.platform[v]}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">
              {t.level}
              <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="rounded-md border bg-card px-2 py-1">
                {ASSISTANT_LEVELS.map((l) => <option key={l} value={l}>{t.levels[l]}</option>)}
              </select>
            </label>
            <Button type="submit" disabled={loading || question.trim().length < 3}>
              {loading && <Loader2 className="size-4 animate-spin" aria-hidden />} {t.ask}
            </Button>
            {remaining !== null && <span className="text-xs text-muted-foreground">{t.remaining(remaining)}</span>}
          </div>
          <p className="text-xs text-muted-foreground">
            {t.warning}
          </p>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        </form>
      </div>
    </div>
  );
}

function PendingView({ pending }: { pending: Pending }) {
  const t = useI18n().t.assistant;
  return (
    <div className="space-y-3">
      <p className="ml-auto max-w-xl rounded-lg bg-primary/10 p-3 text-sm">{pending.question}</p>
      <Card className="space-y-3" aria-busy="true">
        {pending.summary ? (
          <CardTitle>{pending.summary}</CardTitle>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Search className="size-4" aria-hidden /> {t.searching}
          </p>
        )}
        {pending.explanation && <CardDescription className="whitespace-pre-line">{pending.explanation}</CardDescription>}
        {pending.consulted.length > 0 && (
          <p className="text-xs text-muted-foreground">{t.consulted(pending.consulted.map((d) => d.title).join(' · '))}</p>
        )}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" aria-hidden />
          {t.stepsLater}
        </p>
      </Card>
    </div>
  );
}

function AnswerView({ answer, agent, messageId, token }: { answer: AssistantAnswer; agent: string | null; messageId: string | null; token?: string }) {
  const [rated, setRated] = useState<1 | -1 | null>(null);
  const t = useI18n().t.assistant;

  async function rate(rating: 1 | -1) {
    if (!messageId) return;
    await apiPut(`/assistant/messages/${messageId}/feedback`, token, { rating });
    setRated(rating);
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle>{answer.summary}</CardTitle>
        {agent && <Badge>{agent === 'diagnostician' ? t.agentDiagnostic : t.agentTutor}</Badge>}
        {!answer.verified && (
          <Badge className="bg-amber-100 text-amber-900">
            <AlertTriangle className="mr-1 size-3" aria-hidden /> {t.unverified}
          </Badge>
        )}
      </div>
      <CardDescription className="whitespace-pre-line">{answer.explanation}</CardDescription>
      {!answer.verified && (
        <p className="text-xs text-muted-foreground">
          {t.unverifiedNote}
        </p>
      )}

      {answer.steps.length > 0 && (
        <ol className="space-y-4">
          {answer.steps.map((s, i) => (
            <li key={i} className="rounded-md border p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{i + 1}. {s.title}</span>
                <RiskBadge level={s.risk} />
              </div>
              <dl className="mt-2 grid gap-1 text-muted-foreground sm:grid-cols-[8rem_1fr]">
                <dt className="font-medium text-foreground">{t.why}</dt><dd>{s.why}</dd>
                <dt className="font-medium text-foreground">{t.how}</dt><dd>{s.how}</dd>
                <dt className="font-medium text-foreground">{t.when}</dt><dd>{s.when}</dd>
                {s.alternatives.length > 0 && (<><dt className="font-medium text-foreground">{t.alternatives}</dt><dd>{s.alternatives.join(' ; ')}</dd></>)}
              </dl>
              {s.command && (
                <div className="mt-3">
                  <CommandReveal
                    syntax={s.command}
                    riskLevel={s.risk}
                    risks={s.riskNote ? [{ level: s.risk, text: s.riskNote }] : []}
                    masked={s.maskedUntilRisksRead}
                    copyAllowed={s.copyAllowed}
                  />
                  {s.flaggedBy.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">{t.flagged(s.flaggedBy.join(', '))}</p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {answer.checkQuestions.length > 0 && (
        <div className="text-sm">
          <p className="font-medium">{t.checkUnderstanding}</p>
          <ul className="mt-1 list-disc pl-6 text-muted-foreground">{answer.checkQuestions.map((q) => <li key={q}>{q}</li>)}</ul>
        </div>
      )}

      {answer.sources.length > 0 && (
        <div className="text-sm">
          <p className="flex items-center gap-2 font-medium"><BookOpen className="size-4" aria-hidden /> {t.sources}</p>
          <ul className="mt-1 space-y-1">
            {answer.sources.map((s) => (
              <li key={s.ref}>
                [{s.ref}]{' '}
                {s.kind === 'official_doc' ? (
                  <>
                    <Badge className="mr-1 bg-sky-100 text-sky-900">{t.officialDoc}</Badge>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="link">{s.title}</a>
                    {s.attribution && <span className="block pl-6 text-xs text-muted-foreground">{s.attribution}</span>}
                  </>
                ) : (
                  <>
                    <Badge className="mr-1">{t.sysmasterSheet}</Badge>
                    <a href={s.url} className="link">{s.title}</a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {answer.notes.length > 0 && <ul className="text-xs text-muted-foreground">{answer.notes.map((n) => <li key={n}>{n}</li>)}</ul>}

      {messageId && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {t.helpful}
          <Button variant={rated === 1 ? 'default' : 'ghost'} size="sm" aria-label={t.useful} onClick={() => void rate(1)}><ThumbsUp className="size-4" /></Button>
          <Button variant={rated === -1 ? 'default' : 'ghost'} size="sm" aria-label={t.notUseful} onClick={() => void rate(-1)}><ThumbsDown className="size-4" /></Button>
        </div>
      )}
    </Card>
  );
}
