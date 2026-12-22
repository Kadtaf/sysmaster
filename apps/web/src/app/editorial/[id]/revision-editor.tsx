'use client';

import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { AgentProfileContent, CauseContent, CommandContent, ContentIssue, CourseContent, LabContent, PathContent, QuizContent, RevisionDto } from '@sysmaster/contracts';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiError, apiRequest } from '@/lib/client-api';
import { INTL_LOCALE } from '@/i18n/config';
import { useI18n } from '@/i18n/client';
import { contentKindMeta, revisionStatusClass } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { AgentProfileForm } from './agent-profile-form';
import { CauseForm, SimulationPanel } from './cause-form';
import { CommandForm } from './command-form';
import { CourseForm } from './course-form';
import { inputClass, type FormProps } from './form-kit';
import { LabForm } from './lab-form';
import { PathForm } from './path-form';
import { QuizForm } from './quiz-form';

export function RevisionEditor({ initial }: { initial: RevisionDto }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.editorial;
  const [rev, setRev] = useState(initial);
  const [c, setC] = useState<Record<string, unknown>>(initial.content as unknown as Record<string, unknown>);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string; issues?: ContentIssue[]; invalid?: boolean } | null>(null);
  const [comment, setComment] = useState('');
  const [pending, startTransition] = useTransition();
  const ro = !rev.can.edit;
  // Un champ est signalé si une règle le vise, lui ou l'un de ses sous-éléments (« modules » couvre « modules.0.lessons »).
  const flagged = (field: string) => rev.issues.some((i) => i.field === field || i.field.startsWith(`${field}.`));
  const formProps = <C,>(): FormProps<C> => ({
    c: c as C,
    set: (key, value) => {
      setC((prev) => ({ ...prev, [key as string]: value }));
      setDirty(true);
    },
    ro,
    flagged,
    isNew: rev.isNew,
  });

  const run = (fn: () => Promise<RevisionDto>, ok: string) =>
    startTransition(async () => {
      setMessage(null);
      try {
        const next = await fn();
        setRev(next);
        setC(next.content as unknown as Record<string, unknown>);
        setDirty(false);
        setMessage({ kind: 'ok', text: ok });
      } catch (e) {
        const body = e instanceof ApiError ? e.body : {};
        setMessage({ kind: 'error', text: e instanceof Error ? e.message : t.failed, issues: body.issues as ContentIssue[] | undefined, invalid: e instanceof ApiError && e.status === 400 });
      }
    });

  const token = session?.accessToken;
  const save = () => apiRequest<RevisionDto>('PUT', `/editorial/revisions/${rev.id}`, token, c);
  const kind = { ...contentKindMeta[rev.kind], ...t.kinds[rev.kind] };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">{rev.title || kind.newLabel}</h1>
        <span className={cn('rounded px-2 py-0.5 text-xs font-medium', revisionStatusClass[rev.status])}>{t.status[rev.status] ?? rev.status}</span>
        <span className="text-sm text-muted-foreground">
          {kind.label} · {rev.isNew ? t.creation : <>{t.changeOf} <Link className="link" href={kind.href(rev.key)}>{kind.href(rev.key)}</Link></>} · {t.by(rev.author)}
        </span>
      </div>

      {rev.reviewComment && rev.status === 'changes_requested' && (
        <Card className="border-orange-300 dark:border-orange-800">
          <CardTitle>{t.reviewerFeedback(rev.reviewer)}</CardTitle>
          <p className="mt-2 whitespace-pre-wrap text-sm">{rev.reviewComment}</p>
        </Card>
      )}

      <Card className={cn(rev.issues.length ? 'border-orange-300 dark:border-orange-800' : 'border-emerald-300 dark:border-emerald-800')}>
        {rev.issues.length ? (
          <>
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="size-5 text-orange-600" aria-hidden /> {t.beforeSubmit(rev.issues.length)}</CardTitle>
            <CardDescription>{kind.rule}{t.computed}</CardDescription>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{rev.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
          </>
        ) : (
          <CardTitle className="flex items-center gap-2"><CheckCircle2 className="size-5 text-emerald-600" aria-hidden /> {t.complete}</CardTitle>
        )}
      </Card>

      {rev.kind === 'command' && <CommandForm {...formProps<CommandContent>()} />}
      {rev.kind === 'course' && <CourseForm {...formProps<CourseContent>()} />}
      {rev.kind === 'path' && <PathForm {...formProps<PathContent>()} />}
      {rev.kind === 'agent_profile' && <AgentProfileForm {...formProps<AgentProfileContent>()} />}
      {rev.kind === 'quiz' && <QuizForm {...formProps<QuizContent>()} />}
      {rev.kind === 'lab' && <LabForm {...formProps<LabContent>()} />}
      {rev.kind === 'diagnostic_cause' && (
        <>
          <CauseForm {...formProps<CauseContent>()} />
          <SimulationPanel revisionId={rev.id} savedAt={rev.updatedAt} />
        </>
      )}

      {message && (
        <div role={message.kind === 'error' ? 'alert' : 'status'} className={cn('rounded-md border p-3 text-sm', message.kind === 'error' ? 'border-red-300 text-red-700 dark:text-red-300' : 'border-emerald-300 text-emerald-700 dark:text-emerald-300')}>
          {message.text}
          {message.issues && (
            <ul className="mt-2 list-disc pl-5">{message.issues.map((i, k) => (
                // Le champ technique n'est utile que pour une donnée mal formée (400) ; sinon le message suffit.
                <li key={k}>{message.invalid && i.field ? `${i.field} : ` : ''}{i.message}</li>
              ))}</ul>
          )}
        </div>
      )}

      {(rev.can.edit || rev.can.submit || rev.can.withdraw) && (
        <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-background/90 py-3 backdrop-blur">
          {rev.can.edit && (
            <Button disabled={pending || !dirty} onClick={() => run(save, t.saved)}>{t.save}</Button>
          )}
          {rev.can.submit && (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  if (dirty) await save();
                  return apiRequest<RevisionDto>('POST', `/editorial/revisions/${rev.id}/submit`, token);
                }, t.submitted)
              }
            >
              {t.submit}
            </Button>
          )}
          {rev.can.withdraw && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                if (window.confirm(t.withdrawConfirm)) {
                  run(() => apiRequest<RevisionDto>('POST', `/editorial/revisions/${rev.id}/withdraw`, token), t.withdrawn);
                }
              }}
            >
              {t.withdraw}
            </Button>
          )}
        </div>
      )}

      {rev.can.review && (
        <Card className="space-y-3">
          <CardTitle>{t.review}</CardTitle>
          <CardDescription>{t.reviewLead(rev.isNew)}</CardDescription>
          <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} className={inputClass} aria-label={t.commentLabel} placeholder={t.commentPlaceholder} />
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={pending}
              onClick={() => run(() => apiRequest<RevisionDto>('POST', `/editorial/revisions/${rev.id}/review`, token, { decision: 'approve', comment }), t.approved)}
            >
              {t.approve}
            </Button>
            <Button
              variant="outline"
              disabled={pending || !comment.trim()}
              onClick={() => run(() => apiRequest<RevisionDto>('POST', `/editorial/revisions/${rev.id}/review`, token, { decision: 'request_changes', comment }), t.changesRequested)}
            >
              {t.requestChanges}
            </Button>
          </div>
        </Card>
      )}

      {rev.status === 'published' && (
        <p className="text-sm">
          <Link href={kind.href(rev.key)} className="link">{t.viewOnline}</Link>
        </p>
      )}

      <Card>
        <CardTitle>{t.history}</CardTitle>
        <ol className="mt-3 space-y-2 text-sm">
          {rev.history.map((h, k) => (
            <li key={k}>
              <span className="text-muted-foreground">{new Date(h.at).toLocaleString(INTL_LOCALE[locale])}</span> · {h.actor} {t.actions[h.action] ?? h.action}
              {h.comment && <p className="mt-1 whitespace-pre-wrap border-l-2 pl-3 text-muted-foreground">{h.comment}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
