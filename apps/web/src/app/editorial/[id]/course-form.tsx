'use client';

import { DIFFICULTIES, PLATFORMS, type CourseContent } from '@sysmaster/contracts';
import { useState } from 'react';
import { Markdown } from '@/components/markdown';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/client';
import { cn } from '@/lib/utils';
import { Field, FormProps, inputClass, LinesInput, ListEditor } from './form-kit';

type Module = CourseContent['modules'][number];
type Lesson = Module['lessons'][number];
const LESSON_TYPES: Lesson['type'][] = ['reading', 'video', 'interactive', 'lab', 'quiz', 'case_study'];
const emptyLesson = (contentMd: string): Lesson => ({ slug: '', title: '', type: 'reading', estMinutes: 15, objectives: [], contentMd, skills: [] });

function LessonEditor({ l, upd, ro, issue }: { l: Lesson; upd: (v: Lesson) => void; ro: boolean; issue: (f: string) => boolean }) {
  const [preview, setPreview] = useState(ro); // un relecteur lit la leçon mise en forme, un auteur l'écrit
  const { t: all } = useI18n();
  const t = all.editorial.course;
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
        <input aria-label={t.lessonTitle} placeholder={all.editorial.form.title} value={l.title} disabled={ro} onChange={(e) => upd({ ...l, title: e.target.value })} className={inputClass} />
        <input aria-label={t.lessonSlug} placeholder={t.slugPlaceholder} value={l.slug} disabled={ro} onChange={(e) => upd({ ...l, slug: e.target.value })} className={cn(inputClass, 'font-mono', issue('slug') && 'border-orange-400')} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label={t.lessonType} value={l.type} disabled={ro} onChange={(e) => upd({ ...l, type: e.target.value as Lesson['type'] })} className={inputClass}>
          {LESSON_TYPES.map((t) => <option key={t} value={t}>{all.labels.lessonType[t] ?? t}</option>)}
        </select>
        <input aria-label={t.minutes} type="number" min={1} max={600} placeholder={t.minutesPlaceholder} value={l.estMinutes ?? ''} disabled={ro}
          onChange={(e) => upd({ ...l, estMinutes: e.target.value ? Number(e.target.value) : null })} className={inputClass} />
      </div>
      <Field label={t.objectives} hint={t.objectivesHint} issue={issue('objectives')}>
        <LinesInput label={t.lessonObjectives} value={l.objectives} disabled={ro} onChange={(objectives) => upd({ ...l, objectives })} rows={2} />
      </Field>
      <div className="flex items-center justify-between text-sm">
        <span className={cn('font-medium', issue('contentMd') && 'text-orange-700 dark:text-orange-300')}>{t.content}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => setPreview((p) => !p)}>{!preview ? t.preview : ro ? t.source : t.edit}</Button>
      </div>
      {preview ? (
        <div className="rounded-md border p-3"><Markdown>{l.contentMd || t.empty}</Markdown></div>
      ) : (
        <textarea aria-label={t.lessonContent} rows={8} value={l.contentMd} disabled={ro} onChange={(e) => upd({ ...l, contentMd: e.target.value })} className={cn(inputClass, 'font-mono')} />
      )}
      <Field label={t.skills} hint={t.skillsHint}>
        <LinesInput label={t.lessonSkills} value={l.skills} disabled={ro} onChange={(skills) => upd({ ...l, skills })} rows={1} />
      </Field>
    </div>
  );
}

/** Formulaire d'un cours : présentation, puis modules et leçons (réordonnables). */
export function CourseForm({ c, set, ro, flagged, isNew }: FormProps<CourseContent>) {
  const { t: all } = useI18n();
  const f = all.editorial.form;
  const t = all.editorial.course;
  return (
    <>
      <Card className="space-y-4">
        <CardTitle>{f.presentation}</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.title} issue={flagged('title')}><input value={c.title} disabled={ro} onChange={(e) => set('title', e.target.value)} className={inputClass} /></Field>
          <Field label={f.urlSlug} hint={isNew ? 'ex. linux-systemd' : t.fixed} issue={flagged('slug')}>
            <input value={c.slug} disabled={ro || !isNew} onChange={(e) => set('slug', e.target.value)} className={cn(inputClass, 'font-mono')} />
          </Field>
          <Field label={f.platform}>
            <select value={c.platform} disabled={ro} onChange={(e) => set('platform', e.target.value as CourseContent['platform'])} className={inputClass}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label={f.level}>
            <select value={c.difficulty} disabled={ro} onChange={(e) => set('difficulty', e.target.value as CourseContent['difficulty'])} className={inputClass}>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{all.labels.difficulty[d]}</option>)}
            </select>
          </Field>
        </div>
        <Field label={f.summary} hint={t.summaryHint} issue={flagged('summary')}>
          <textarea rows={2} value={c.summary} disabled={ro} onChange={(e) => set('summary', e.target.value)} className={inputClass} />
        </Field>
      </Card>

      <Card className="space-y-4">
        <CardTitle>{t.plan}</CardTitle>
        <CardDescription>{t.planHelp}</CardDescription>
        <ListEditor<Module>
          title={t.modules} hint={t.modulesHint} issue={flagged('modules')} reorder addLabel={t.addModule}
          items={c.modules} disabled={ro} empty={{ title: '', lessons: [] }} onChange={(v) => set('modules', v)}
          render={(m, updModule, mi) => (
            <>
              <input aria-label={t.moduleTitle(mi + 1)} placeholder={t.module(mi + 1)} value={m.title} disabled={ro}
                onChange={(e) => updModule({ ...m, title: e.target.value })} className={cn(inputClass, 'font-medium')} />
              <ListEditor<Lesson>
                title={t.lessons} hint={t.lessonsHint} reorder addLabel={t.addLesson}
                items={m.lessons} disabled={ro} empty={emptyLesson(t.template)} onChange={(lessons) => updModule({ ...m, lessons })}
                render={(l, updLesson, li) => (
                  <LessonEditor l={l} upd={updLesson} ro={ro} issue={(f) => flagged(`modules.${mi}.lessons.${li}.${f}`)} />
                )}
              />
            </>
          )}
        />
      </Card>
    </>
  );
}
