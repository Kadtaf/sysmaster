'use client';

import Link from 'next/link';
import { signIn, useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import { ArrowBigDown, ArrowBigUp, CheckCircle2, EyeOff, Flag, Lock, Pencil } from 'lucide-react';
import type { PostDto, ThreadDto, VoteTarget } from '@sysmaster/contracts';
import { Markdown } from '@/components/markdown';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiError, apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { messages } from '@/i18n/messages';
import { since } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { SharedScript } from './shared-script';

const textarea = 'mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm';
const errorText = (e: unknown, fallback: string) =>
  e instanceof ApiError && Array.isArray(e.body.issues) && e.body.issues.length
    ? (e.body.issues as { message: string }[]).map((i) => i.message).join(' ')
    : e instanceof Error ? e.message : fallback;

type Tr = (typeof messages)['fr']['community'];

function Votes({ score, myVote, onVote, disabled, label, tr }: { score: number; myVote: -1 | 0 | 1; onVote: (v: -1 | 0 | 1) => void; disabled: boolean; label: string; tr: Tr }) {
  return (
    <div className="flex w-10 shrink-0 flex-col items-center text-sm" aria-label={tr.votesOf(label)}>
      <button type="button" disabled={disabled} onClick={() => onVote(myVote === 1 ? 0 : 1)} aria-pressed={myVote === 1} aria-label={tr.useful}
        className={cn('rounded p-1 hover:bg-muted disabled:opacity-40', myVote === 1 && 'text-primary')}>
        <ArrowBigUp className="size-6" aria-hidden fill={myVote === 1 ? 'currentColor' : 'none'} />
      </button>
      <span className="font-semibold" aria-live="polite">{score}</span>
      <button type="button" disabled={disabled} onClick={() => onVote(myVote === -1 ? 0 : -1)} aria-pressed={myVote === -1} aria-label={tr.notUseful}
        className={cn('rounded p-1 hover:bg-muted disabled:opacity-40', myVote === -1 && 'text-red-600 dark:text-red-400')}>
        <ArrowBigDown className="size-6" aria-hidden fill={myVote === -1 ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}

function HiddenNotice({ reason, tr }: { reason: string | null; tr: Tr }) {
  return (
    <p className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
      <EyeOff className="size-4 shrink-0" aria-hidden /> {tr.hiddenNotice(reason)}
    </p>
  );
}

/** Formulaire de signalement replié derrière un bouton. */
function ReportButton({ onReport, tr }: { onReport: (reason: string) => Promise<void>; tr: Tr }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [done, setDone] = useState(false);
  if (done) return <span className="text-xs text-muted-foreground">{tr.reportSent}</span>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <Flag className="size-3" aria-hidden /> {tr.report}
      </button>
    );
  }
  return (
    <form className="flex w-full flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); await onReport(reason); setDone(true); }}>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr.reportPlaceholder}
        aria-label={tr.reportLabel} className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-xs" minLength={5} required />
      <Button size="sm" variant="outline" type="submit">{tr.send}</Button>
      <Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>{tr.cancel}</Button>
    </form>
  );
}

export function ThreadView({ initial }: { initial: ThreadDto }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const tr = all.community;
  const token = session?.accessToken;
  const [t, setT] = useState(initial);
  const [reply, setReply] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<void>) =>
    start(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(errorText(e, tr.failed));
      }
    });

  const vote = (type: VoteTarget, id: string, value: -1 | 0 | 1) =>
    run(async () => {
      if (!session) return void signIn('keycloak');
      const r = await apiRequest<{ score: number; myVote: -1 | 0 | 1 }>('PUT', `/community/${type === 'thread' ? 'threads' : 'posts'}/${id}/vote`, token, { value });
      setT((cur) => type === 'thread'
        ? { ...cur, score: r.score, myVote: r.myVote }
        : { ...cur, posts: cur.posts.map((p) => (p.id === id ? { ...p, score: r.score, myVote: r.myVote } : p)) });
    });

  const report = (targetType: VoteTarget, targetId: string) => async (reason: string) => {
    await apiRequest('POST', '/community/reports', token, { targetType, targetId, reason });
  };

  const accept = (postId: string | null) => run(async () => setT(await apiRequest<ThreadDto>('PUT', `/community/threads/${t.id}/accepted`, token, { postId })));
  const review = (reviewed: boolean) => run(async () => setT(await apiRequest<ThreadDto>('PUT', `/community/threads/${t.id}/script-review`, token, { reviewed })));
  const lock = () => run(async () => {
    const r = await apiRequest<{ locked: boolean }>('PUT', `/community/threads/${t.id}/lock`, token, { locked: !t.isLocked });
    setT((cur) => ({ ...cur, isLocked: r.locked, replyBlocker: r.locked ? tr.lockedBlocker : null }));
  });
  const send = () => run(async () => {
    setT(await apiRequest<ThreadDto>('POST', `/community/threads/${t.id}/posts`, token, { bodyMd: reply }));
    setReply('');
  });
  const saveEdit = () => run(async () => {
    if (!editing) return;
    setT(await apiRequest<ThreadDto>('PUT', `/community/posts/${editing.id}`, token, { bodyMd: editing.body }));
    setEditing(null);
  });

  const canVoteOn = (mine: boolean, hidden: boolean) => !mine && !hidden && !pending;

  const postCard = (p: PostDto) => (
    <li key={p.id} id={`post-${p.id}`} className="scroll-mt-20">
      <Card className={cn('flex gap-3', p.accepted && 'border-emerald-600 dark:border-emerald-500')}>
        <Votes score={p.score} myVote={p.myVote} disabled={!canVoteOn(p.mine, !!p.hidden)} onVote={(v) => vote('post', p.id, v)} label={tr.ofAnswer} tr={tr} />
        <div className="min-w-0 flex-1 space-y-3">
          {p.accepted && (
            <p className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-4" aria-hidden /> {tr.acceptedAnswer}
            </p>
          )}
          {p.hidden && <HiddenNotice reason={p.hidden.reason} tr={tr} />}
          {editing?.id === p.id ? (
            <div className="space-y-2">
              <textarea rows={8} value={editing.body} onChange={(e) => setEditing({ id: p.id, body: e.target.value })} className={textarea} aria-label={tr.editAnswer} />
              <div className="flex gap-2">
                <Button size="sm" onClick={saveEdit} disabled={pending}>{tr.save}</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{tr.cancel}</Button>
              </div>
            </div>
          ) : (
            p.bodyMd && <Markdown ugc>{p.bodyMd}</Markdown>
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>{p.author.displayName} · {tr.level(p.author.level)} · {since(p.createdAt, locale)}{p.editedAt && tr.edited}</span>
            {p.mine && !p.hidden && editing?.id !== p.id && (
              <button type="button" onClick={() => setEditing({ id: p.id, body: p.bodyMd })} className="inline-flex items-center gap-1 hover:text-foreground">
                <Pencil className="size-3" aria-hidden /> {tr.edit}
              </button>
            )}
            {t.can.accept && !p.hidden && (
              <button type="button" disabled={pending} onClick={() => accept(p.accepted ? null : p.id)} className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                {p.accepted ? tr.unaccept : tr.accept}
              </button>
            )}
            {session && !p.mine && !p.hidden && <ReportButton onReport={report('post', p.id)} tr={tr} />}
          </div>
        </div>
      </Card>
    </li>
  );

  return (
    <article className="space-y-6">
      <Card className="flex gap-3">
        <Votes score={t.score} myVote={t.myVote} disabled={!canVoteOn(t.mine, !!t.hidden)} onVote={(v) => vote('thread', t.id, v)} label={tr.ofThread} tr={tr} />
        <div className="min-w-0 flex-1 space-y-3">
          <h1 className="text-2xl font-bold">
            {t.isLocked && <Lock className="mr-2 inline size-5" aria-label={tr.locked} />}
            {t.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge>{tr.kinds[t.kind]}</Badge>
            {t.lab && <Link href={`/labs/${t.lab.slug}`} className="rounded bg-muted px-1.5 py-0.5 hover:underline">{tr.labPrefix(t.lab.title)}</Link>}
            {t.answered && <Badge className="bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">{tr.solved}</Badge>}
            {t.tags.map((tag) => <Link key={tag} href={`/communaute?tag=${encodeURIComponent(tag)}`} className="rounded bg-muted px-1.5 py-0.5 hover:underline">#{tag}</Link>)}
            <span>{t.author.displayName} · {tr.level(t.author.level)} · {since(t.createdAt, locale)}</span>
          </div>
          {t.hidden && <HiddenNotice reason={t.hidden.reason} tr={tr} />}
          {t.spoilerLocked ? (
            <p className="rounded-md border border-dashed p-4 text-sm">
              {tr.spoilerBefore} <Link href={`/labs/${t.lab?.slug}`} className="font-medium underline">{t.lab?.title}</Link>.{' '}
              {tr.spoilerAfter}
            </p>
          ) : (
            <Markdown ugc>{t.bodyMd}</Markdown>
          )}
          {t.scriptDetail && <SharedScript script={t.scriptDetail} canReview={t.can.reviewScript} onReview={review} pending={pending} />}
          <div className="flex flex-wrap gap-3">
            {session && !t.mine && !t.hidden && <ReportButton onReport={report('thread', t.id)} tr={tr} />}
            {t.can.moderate && (
              <button type="button" onClick={lock} disabled={pending} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <Lock className="size-3" aria-hidden /> {t.isLocked ? tr.reopen : tr.lock}
              </button>
            )}
          </div>
        </div>
      </Card>

      <section aria-label={tr.answersSection} className="space-y-3">
        <h2 className="text-lg font-semibold">{tr.answerCount(t.postCount)}{t.spoilerLocked && t.postCount > 0 && tr.visibleOnceSolved}</h2>
        {t.can.accept && !t.answered && t.posts.length > 0 && (
          <p className="text-sm text-muted-foreground">{tr.acceptHint}</p>
        )}
        <ul className="space-y-3">{t.posts.map(postCard)}</ul>
      </section>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <section aria-label={tr.replySection}>
        {!session ? (
          <Card>
            <p className="text-sm">
              <button type="button" onClick={() => signIn('keycloak')} className="font-medium underline">{tr.signIn}</button>{tr.signInToReply}
            </p>
          </Card>
        ) : t.can.reply ? (
          <Card className="space-y-3">
            <label className="block text-sm font-medium">
              {tr.yourAnswer}
              <textarea rows={7} value={reply} onChange={(e) => setReply(e.target.value)} className={textarea}
                placeholder={tr.answerPlaceholder} />
            </label>
            <p className="text-xs text-muted-foreground">{tr.riskyWarning}</p>
            <Button onClick={send} disabled={pending || reply.trim().length < 20}>{tr.publishAnswer}</Button>
          </Card>
        ) : (
          t.replyBlocker && <p className="text-sm text-muted-foreground">{t.replyBlocker}</p>
        )}
      </section>
    </article>
  );
}
