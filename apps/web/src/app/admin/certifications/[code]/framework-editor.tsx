'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { AdminCertificationDetailDto, CertificationFrameworkDto, FrameworkContent } from '@sysmaster/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { INTL_LOCALE } from '@/i18n/config';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

type Domain = FrameworkContent['domains'][number];
type Skill = Domain['skills'][number];
const field = 'mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-ring';
const empty = { fr: '', en: '' };

/** Les codes de compétence suivent leur domaine et leur rang : SVC-1, SVC-2… */
const numbered = (domains: Domain[]): FrameworkContent => ({
  domains: domains.map((d) => ({ ...d, skills: d.skills.map((s, i) => ({ ...s, code: `${d.code}-${i + 1}` })) })),
});

/** Relire, corriger et publier le référentiel d'une certification. Une version publiée ne change plus. */
export function FrameworkEditor({ initial }: { initial: AdminCertificationDetailDto }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.admin.framework;
  const [detail, setDetail] = useState(initial);
  const draft = detail.frameworks.find((f) => f.status === 'draft') ?? null;
  const [domains, setDomains] = useState<Domain[]>(draft?.content.domains ?? []);
  const [dirty, setDirty] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const day = (iso: string) => new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'medium', timeZone: 'UTC' });

  const edit = (next: Domain[]) => {
    setDomains(next);
    setDirty(true);
    setReviewed(false);
  };
  const editDomain = (i: number, change: Partial<Domain>) => edit(domains.map((d, k) => (k === i ? { ...d, ...change } : d)));
  const editSkill = (i: number, j: number, change: Partial<Skill>) =>
    editDomain(i, { skills: domains[i].skills.map((s, k) => (k === j ? { ...s, ...change } : s)) });

  const call = (method: 'POST' | 'PUT', path: string, body: unknown, done: string) =>
    startTransition(async () => {
      setMessage(null);
      try {
        const d = await apiRequest<AdminCertificationDetailDto>(method, `/admin/certifications/${detail.code}/framework-draft${path}`, session?.accessToken, body);
        setDetail(d);
        setDomains(d.frameworks.find((f) => f.status === 'draft')?.content.domains ?? []);
        setDirty(false);
        setReviewed(false);
        setMessage({ text: done, error: false });
      } catch (e) {
        setMessage({ text: e instanceof Error ? e.message : all.admin.actionFailed, error: true });
      }
    });

  const state = (f: CertificationFrameworkDto) => (
    <Badge className={f.status === 'published' ? 'bg-green-700 text-white' : undefined}>{t.status[f.status]}</Badge>
  );

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/certifications" className="text-sm text-muted-foreground hover:text-foreground">← {all.admin.certifications.title}</Link>
        <h1 className="mt-2 text-3xl font-bold">{t.title(detail.title)}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead}</p>
      </div>

      {draft ? (
        <form
          className="space-y-6"
          aria-labelledby="brouillon"
          onSubmit={(e) => { e.preventDefault(); call('PUT', '', { revision: draft.revision, content: numbered(domains) }, t.saved); }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="brouillon" className="text-xl font-semibold">{t.draftTitle(draft.version)}</h2>
            {state(draft)}
          </div>
          <CardDescription>{draft.updatedBy ? t.editedBy(draft.updatedBy, day(draft.updatedAt)) : t.neverReviewed}</CardDescription>

          {domains.map((d, i) => (
            <Card key={i} role="group" aria-label={t.domain(d.title[locale] || String(i + 1))} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-[6rem_1fr_1fr]">
                <label className="text-sm font-medium">{t.domainCode}
                  <input className={`${field} font-mono`} value={d.code} maxLength={3} pattern="[A-Z]{3}" required onChange={(e) => editDomain(i, { code: e.target.value.toUpperCase() })} />
                </label>
                <label className="text-sm font-medium">{t.domainFr}
                  <input className={field} value={d.title.fr} minLength={3} maxLength={300} required onChange={(e) => editDomain(i, { title: { ...d.title, fr: e.target.value } })} />
                </label>
                <label className="text-sm font-medium">{t.domainEn}
                  <input className={field} value={d.title.en} minLength={3} maxLength={300} required onChange={(e) => editDomain(i, { title: { ...d.title, en: e.target.value } })} />
                </label>
              </div>
              <ol className="space-y-4">
                {d.skills.map((s, j) => {
                  const code = `${d.code}-${j + 1}`;
                  return (
                    <li key={j}>
                      <fieldset className="space-y-2 rounded-md border p-3">
                        <legend className="px-1 font-mono text-sm">{code}</legend>
                        <label className="block text-sm font-medium">{t.skillFr}
                          <textarea className={field} rows={2} value={s.statement.fr} minLength={3} maxLength={300} required onChange={(e) => editSkill(i, j, { statement: { ...s.statement, fr: e.target.value } })} />
                        </label>
                        <label className="block text-sm font-medium">{t.skillEn}
                          <textarea className={field} rows={2} value={s.statement.en} minLength={3} maxLength={300} required onChange={(e) => editSkill(i, j, { statement: { ...s.statement, en: e.target.value } })} />
                        </label>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                          <label className="inline-flex items-center gap-2">
                            <input type="checkbox" checked={s.exam} onChange={(e) => editSkill(i, j, { exam: e.target.checked })} /> {t.byExam}
                          </label>
                          {detail.requiredLabs.map((l) => (
                            <label key={l.slug} className="inline-flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={s.labs.includes(l.slug)}
                                onChange={(e) => editSkill(i, j, { labs: e.target.checked ? [...s.labs, l.slug] : s.labs.filter((x) => x !== l.slug) })}
                              /> {t.byLab(l.title)}
                            </label>
                          ))}
                          {d.skills.length > 1 && (
                            <Button type="button" variant="ghost" size="sm" aria-label={t.removeSkillLabel(code)} onClick={() => editDomain(i, { skills: d.skills.filter((_, k) => k !== j) })}>{t.remove}</Button>
                          )}
                        </div>
                      </fieldset>
                    </li>
                  );
                })}
              </ol>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => editDomain(i, { skills: [...d.skills, { code: '', statement: empty, exam: true, labs: [] }] })}>{t.addSkill}</Button>
                {domains.length > 1 && <Button type="button" variant="ghost" size="sm" onClick={() => edit(domains.filter((_, k) => k !== i))}>{t.removeDomain}</Button>}
              </div>
            </Card>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => edit([...domains, { code: '', title: empty, skills: [{ code: '', statement: empty, exam: true, labs: [] }] }])}>{t.addDomain}</Button>
            <Button type="submit" disabled={pending || !dirty}>{t.save}</Button>
          </div>

          <Card className="space-y-3">
            <h3 className="font-semibold">{t.publishTitle}</h3>
            <CardDescription>{t.publishLead(draft.label)}</CardDescription>
            {draft.problems.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-sm text-red-700 dark:text-red-400">
                {draft.problems.map((p) => <li key={`${p.kind}-${p.ref}`}>{t.problems[p.kind](p.ref)}</li>)}
              </ul>
            )}
            {dirty && <p className="text-sm font-medium">{t.saveFirst}</p>}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={reviewed} disabled={dirty || draft.problems.length > 0} onChange={(e) => setReviewed(e.target.checked)} />
              {t.reviewed}
            </label>
            <Button type="button" disabled={pending || dirty || !reviewed || draft.problems.length > 0} onClick={() => call('POST', '/publish', { revision: draft.revision, reviewed: true }, t.publishedOk(draft.label))}>{t.publish}</Button>
          </Card>
        </form>
      ) : detail.frameworks.length > 0 ? (
        <Button disabled={pending} onClick={() => call('POST', '', undefined, t.draftCreated)}>{t.createDraft}</Button>
      ) : <CardDescription>{t.none}</CardDescription>}

      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-700 dark:text-red-400' : 'text-sm'}>{message.text}</p>}

      {detail.frameworks.some((f) => f.status !== 'draft') && (
        <section aria-labelledby="versions" className="space-y-3">
          <h2 id="versions" className="text-xl font-semibold">{t.versions}</h2>
          {detail.frameworks.filter((f) => f.status !== 'draft').map((f) => (
            <Card key={f.label} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-mono font-semibold">{f.label}</h3>{state(f)}</div>
              <CardDescription>{t.publishedBy(f.publishedBy ?? '—', f.publishedAt ? day(f.publishedAt) : '')}</CardDescription>
              <details className="text-sm">
                <summary className="cursor-pointer">{t.seeContent}</summary>
                {f.content.domains.map((d) => (
                  <div key={d.code} className="mt-3">
                    <p className="font-medium">{d.title[locale]}</p>
                    <ul className="list-disc pl-5 text-muted-foreground">{d.skills.map((s) => <li key={s.code}><span className="font-mono">{s.code}</span> {s.statement[locale]}</li>)}</ul>
                  </div>
                ))}
              </details>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
