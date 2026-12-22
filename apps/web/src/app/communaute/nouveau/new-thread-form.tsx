'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect, useState, useTransition } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { RISK_LEVELS, SCRIPT_LANGUAGES, type CommunityCategoryDto, type RiskLevel, type ScriptLanguage, type SimilarThreadDto, type ThreadKind } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { publicApiBase } from '@/lib/api-base';
import { ApiError, apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

const field = 'mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm';

const KINDS: ThreadKind[] = ['question', 'discussion', 'script_share', 'lab_share'];

export function NewThreadForm({ categories, initialCategory, initialKind, labs }: {
  categories: CommunityCategoryDto[];
  initialCategory?: string;
  initialKind?: ThreadKind;
  labs: { slug: string; title: string }[];
}) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.community;
  const router = useRouter();
  const [categorySlug, setCategory] = useState(categories.some((c) => c.slug === initialCategory) ? initialCategory! : categories[0]?.slug ?? '');
  const [kind, setKind] = useState<ThreadKind>(initialKind ?? 'question');
  const [labSlug, setLabSlug] = useState(labs[0]?.slug ?? '');
  const [script, setScript] = useState<{ language: ScriptLanguage; code: string; explanation: string; riskLevel: RiskLevel }>({
    language: 'bash', code: '', explanation: '', riskLevel: 'low',
  });
  const [title, setTitle] = useState('');
  const [bodyMd, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [similar, setSimilar] = useState<SimilarThreadDto[]>([]);
  const [issues, setIssues] = useState<{ field: string; message: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Questions proches du titre : souvent, la réponse existe déjà.
  useEffect(() => {
    if (title.trim().length < 8) return setSimilar([]);
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${publicApiBase}/community/similar?q=${encodeURIComponent(title)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then(setSimilar)
        .catch(() => undefined);
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [title]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      setIssues([]);
      try {
        const { id } = await apiRequest<{ id: string }>('POST', '/community/threads', session?.accessToken, {
          categorySlug, kind, title, bodyMd, tags: tags.split(',').map((s) => s.trim()).filter(Boolean),
          ...(kind === 'script_share' ? { script } : {}),
          ...(kind === 'lab_share' ? { labSlug } : {}),
        });
        router.push(`/communaute/${id}`);
      } catch (err) {
        if (err instanceof ApiError && Array.isArray(err.body.issues)) setIssues(err.body.issues as { field: string; message: string }[]);
        else setError(err instanceof Error ? err.message : t.publishFailed);
      }
    });
  };
  const issue = (f: string) => issues.find((i) => i.field === f)?.message;

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {t.category}
          <select value={categorySlug} onChange={(e) => setCategory(e.target.value)} className={field}>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className="font-medium">{t.type}</legend>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {KINDS.map((k) => (
              <label key={k} className="flex items-center gap-2"><input type="radio" checked={kind === k} onChange={() => setKind(k)} /> {t.kinds[k]}</label>
            ))}
          </div>
        </fieldset>
      </div>

      <label className="block text-sm font-medium">
        {t.titleField}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={field}
          placeholder={t.titlePlaceholder} aria-invalid={!!issue('title')} />
        {issue('title') && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{issue('title')}</span>}
      </label>

      {similar.length > 0 && (
        <Card className="space-y-2" aria-live="polite">
          <CardTitle className="text-base">{t.similar}</CardTitle>
          <ul className="space-y-1 text-sm">
            {similar.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                {s.answered && <CheckCircle2 className="size-4 text-emerald-600" aria-label={t.solvedIcon} />}
                <Link href={`/communaute/${s.id}`} target="_blank" className="underline">{s.title}</Link>
                <span className="text-muted-foreground">{t.similarCount(s.postCount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {kind === 'lab_share' && (
        <label className="block text-sm font-medium">
          {t.lab}
          <select value={labSlug} onChange={(e) => setLabSlug(e.target.value)} className={field}>
            {labs.map((l) => <option key={l.slug} value={l.slug}>{l.title}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            {t.labShareNote}
          </span>
          {issue('labSlug') && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{issue('labSlug')}</span>}
        </label>
      )}

      <label className="block text-sm font-medium">
        {kind === 'script_share' ? t.context : kind === 'lab_share' ? t.approach : t.details}
        <textarea rows={10} value={bodyMd} onChange={(e) => setBody(e.target.value)} className={`${field} font-mono`} aria-invalid={!!issue('bodyMd')}
          placeholder={t.detailsPlaceholder} />
        {issue('bodyMd') && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{issue('bodyMd')}</span>}
      </label>

      {kind === 'script_share' && (
        <fieldset className="space-y-4 rounded-lg border p-4">
          <legend className="px-1 text-sm font-medium">{t.script}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              {t.language}
              <select value={script.language} onChange={(e) => setScript({ ...script, language: e.target.value as ScriptLanguage })} className={field}>
                {SCRIPT_LANGUAGES.map((l) => <option key={l} value={l}>{t.scriptLanguages[l]}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              {t.riskLevel}
              <select value={script.riskLevel} onChange={(e) => setScript({ ...script, riskLevel: e.target.value as RiskLevel })} className={field}>
                {RISK_LEVELS.map((r) => <option key={r} value={r}>{all.risk[r]}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium">
            {t.code}
            <textarea rows={12} value={script.code} onChange={(e) => setScript({ ...script, code: e.target.value })} spellCheck={false}
              className={`${field} font-mono`} aria-invalid={!!issue('script.code')} />
          </label>
          <label className="block text-sm font-medium">
            {t.explanation} <span className="font-normal text-muted-foreground">{t.explanationHint}</span>
            <textarea rows={5} value={script.explanation} onChange={(e) => setScript({ ...script, explanation: e.target.value })}
              className={field} aria-invalid={!!issue('script.explanation')} />
            {issue('script.explanation') && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{issue('script.explanation')}</span>}
          </label>
          <p className="text-xs text-muted-foreground">
            {t.riskRaised}
          </p>
        </fieldset>
      )}

      <label className="block text-sm font-medium">
        {t.tags} <span className="font-normal text-muted-foreground">{t.tagsHint}</span>
        <input value={tags} onChange={(e) => setTags(e.target.value)} className={field} placeholder="nginx, systemd" />
      </label>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <Button type="submit" disabled={pending}>{t.publish}</Button>
    </form>
  );
}
