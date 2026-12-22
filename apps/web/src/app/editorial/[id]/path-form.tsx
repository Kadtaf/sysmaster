'use client';

import { DIFFICULTIES, type PathContent } from '@sysmaster/contracts';
import { Card, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/client';
import { cn } from '@/lib/utils';
import { Field, FormProps, inputClass, ListEditor } from './form-kit';

/** Formulaire d'un parcours : présentation et suite ordonnée de cours publiés. */
export function PathForm({ c, set, ro, flagged, isNew }: FormProps<PathContent>) {
  const { t: all } = useI18n();
  const f = all.editorial.form;
  const t = all.editorial.path;
  return (
    <>
      <Card className="space-y-4">
        <CardTitle>{f.presentation}</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.title} issue={flagged('title')}><input value={c.title} disabled={ro} onChange={(e) => set('title', e.target.value)} className={inputClass} /></Field>
          <Field label={f.urlSlug} hint={isNew ? 'ex. administrateur-linux' : t.fixed} issue={flagged('slug')}>
            <input value={c.slug} disabled={ro || !isNew} onChange={(e) => set('slug', e.target.value)} className={cn(inputClass, 'font-mono')} />
          </Field>
          <Field label={t.career} hint={t.careerHint} issue={flagged('career')}>
            <input value={c.career ?? ''} disabled={ro} onChange={(e) => set('career', e.target.value || null)} className={cn(inputClass, 'font-mono')} />
          </Field>
          <Field label={f.level}>
            <select value={c.difficulty} disabled={ro} onChange={(e) => set('difficulty', e.target.value as PathContent['difficulty'])} className={inputClass}>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{all.labels.difficulty[d]}</option>)}
            </select>
          </Field>
          <Field label={t.hours}>
            <input type="number" min={1} value={c.estHours ?? ''} disabled={ro} onChange={(e) => set('estHours', e.target.value ? Number(e.target.value) : null)} className={inputClass} />
          </Field>
        </div>
        <Field label={f.summary} hint={t.summaryHint} issue={flagged('summary')}>
          <textarea rows={3} value={c.summary} disabled={ro} onChange={(e) => set('summary', e.target.value)} className={inputClass} />
        </Field>
      </Card>
      <Card className="space-y-4">
        <ListEditor<string>
          title={t.courses} hint={t.coursesHint} issue={flagged('courses')} reorder addLabel={t.addCourse}
          items={c.courses} disabled={ro} empty="" onChange={(v) => set('courses', v)}
          render={(slug, upd, i) => (
            <input aria-label={t.course(i + 1)} placeholder="linux-systemd" value={slug} disabled={ro} onChange={(e) => upd(e.target.value)} className={cn(inputClass, 'font-mono')} />
          )}
        />
      </Card>
    </>
  );
}
