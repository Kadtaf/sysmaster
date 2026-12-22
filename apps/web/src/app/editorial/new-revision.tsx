'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import { CONTENT_KINDS, DIFFICULTIES, LAB_CATEGORIES, type ContentKind, type LabCategory, type LabDraftDto, type QuizDraftDto, type RevisionDto } from '@sysmaster/contracts';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiError, apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { contentKindMeta } from '@/lib/labels';

export function NewRevision() {
  const { data: session } = useSession();
  const router = useRouter();
  const { t: all } = useI18n();
  const t = all.editorial;
  const [slug, setSlug] = useState('');
  const [kind, setKind] = useState<ContentKind>('command');
  const meta = { ...contentKindMeta[kind], ...t.kinds[kind] };
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const draftQuiz = () =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await apiRequest<QuizDraftDto>('POST', '/editorial/quiz-drafts', session?.accessToken, { commandSlug: slug.trim(), count: 5 });
        router.push(`/editorial/${r.revisionId}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : t.draftFailed);
      }
    });

  const create = (fromSlug?: string) =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await apiRequest<RevisionDto>('POST', '/editorial/revisions', session?.accessToken, { kind, ...(fromSlug ? { from: fromSlug } : {}) });
        router.push(`/editorial/${r.id}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : t.createFailed);
      }
    });

  return (
    <Card className="space-y-4">
      <CardTitle>{t.contribute}</CardTitle>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block text-muted-foreground">{t.contentType}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as ContentKind)} className="mt-1 rounded-md border bg-background px-3 py-2 text-sm">
            {CONTENT_KINDS.map((k) => <option key={k} value={k}>{t.kinds[k].label}</option>)}
          </select>
        </label>
        <Button disabled={pending} onClick={() => create()}>{meta.newLabel}</Button>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (slug.trim()) create(slug.trim());
          }}
        >
          <label className="text-sm">
            <span className="block text-muted-foreground">{t.editExisting}</span>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder={meta.placeholder}
              className="mt-1 w-56 rounded-md border bg-background px-3 py-2 font-mono text-sm"
            />
          </label>
          <Button type="submit" variant="outline" disabled={pending || !slug.trim()}>{t.proposeChange}</Button>
        </form>
        {kind === 'quiz' && (
          <Button variant="outline" disabled={pending || !slug.trim()} onClick={draftQuiz} title={t.aiQuizTitle}>
            <Sparkles className="size-4" aria-hidden /> {t.aiQuiz}
          </Button>
        )}
      </div>
      <CardDescription>{t.slugHelp(meta.href(meta.placeholder))}</CardDescription>
      {kind === 'quiz' && <CardDescription>{t.aiQuizHelp}</CardDescription>}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {kind === 'lab' && <LabDraftForm />}
    </Card>
  );
}

/**
 * Brouillon de lab par l'IA : l'auteur décrit l'incident, l'IA propose le lab complet. L'API rejoue
 * la démarche proposée sur le simulateur (une passe de correction au plus) avant d'ouvrir la révision.
 */
function LabDraftForm() {
  const { data: session } = useSession();
  const router = useRouter();
  const { t: all } = useI18n();
  const t = all.editorial.labDraft;
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState<LabCategory>('linux');
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>('beginner');
  const [error, setError] = useState<{ message: string; issues: string[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const field = 'mt-1 rounded-md border bg-background px-3 py-2 text-sm';

  const submit = () =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await apiRequest<LabDraftDto>('POST', '/editorial/lab-drafts', session?.accessToken, { topic: topic.trim(), category, difficulty });
        router.push(`/editorial/${r.revisionId}`);
      } catch (e) {
        const issues = e instanceof ApiError && Array.isArray(e.body.issues) ? (e.body.issues as string[]) : [];
        setError({ message: e instanceof Error ? e.message : all.editorial.draftFailed, issues });
      }
    });

  return (
    <form
      className="space-y-3 border-t pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (topic.trim().length >= 10) submit();
      }}
    >
      <label className="block text-sm">
        <span className="block text-muted-foreground">{t.describe}</span>
        <textarea
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          rows={3}
          maxLength={1000}
          placeholder={t.placeholder}
          className={`${field} w-full`}
        />
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block text-muted-foreground">{t.category}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as LabCategory)} className={field}>
            {LAB_CATEGORIES.map((c) => <option key={c} value={c}>{all.labCategory[c]}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted-foreground">{t.difficulty}</span>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as (typeof DIFFICULTIES)[number])} className={field}>
            {DIFFICULTIES.map((d) => <option key={d} value={d}>{all.labels.difficulty[d]}</option>)}
          </select>
        </label>
        <Button type="submit" variant="outline" disabled={pending || topic.trim().length < 10}>
          <Sparkles className="size-4" aria-hidden /> {pending ? t.running : t.submit}
        </Button>
      </div>
      <CardDescription>{t.help}</CardDescription>
      {error && (
        <div role="alert" className="text-sm text-red-600 dark:text-red-400">
          <p>{error.message}</p>
          {error.issues.length > 0 && <ul className="mt-1 list-disc pl-5">{error.issues.slice(0, 8).map((i) => <li key={i}>{i}</li>)}</ul>}
        </div>
      )}
    </form>
  );
}
