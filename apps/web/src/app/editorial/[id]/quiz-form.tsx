'use client';

import { DIFFICULTIES, PLATFORMS, type QuizContent, type QuizQuestion } from '@sysmaster/contracts';
import { Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/client';
import { cn } from '@/lib/utils';
import { Field, FormProps, inputClass, ListEditor } from './form-kit';

const LETTERS = 'abcdef';
const emptyQuestion: QuizQuestion = {
  type: 'single', promptMd: '', choices: [{ id: 'a', text: '' }, { id: 'b', text: '' }, { id: 'c', text: '' }], answer: [],
  explanation: '', difficulty: 'beginner', generatedByAi: false,
};

/** Change le type d'une question en gardant ce qui a encore un sens. */
function retype(q: QuizQuestion, type: QuizQuestion['type']): QuizQuestion {
  const choices = q.type === 'command' ? emptyQuestion.choices : q.choices;
  if (type === 'command') return { ...q, type, choices: [], answer: q.type === 'command' ? q.answer : [''] };
  // Remettre dans l'ordre : les étapes s'écrivent dans le bon ordre, la réponse suit la liste.
  if (type === 'ordering') return { ...q, type, choices, answer: choices.map((c) => c.id) };
  return { ...q, type, choices, answer: q.type === 'single' || q.type === 'multiple' ? q.answer.slice(0, 1) : [] };
}

/** Étapes réécrites avec des lettres dans l'ordre de la liste, et la réponse qui en découle. */
function steps(q: QuizQuestion, texts: string[]): QuizQuestion {
  const choices = texts.map((text, k) => ({ id: LETTERS[k], text }));
  return { ...q, choices, answer: choices.map((c) => c.id) };
}

/** Formulaire d'un quiz : chaque question, ses choix, la ou les bonnes réponses et l'explication. */
export function QuizForm({ c, set, ro, flagged, isNew }: FormProps<QuizContent>) {
  const { t: all } = useI18n();
  const f = all.editorial.form;
  const t = all.editorial.quiz;
  return (
    <>
      <Card className="space-y-4">
        <CardTitle>{f.presentation}</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.title} issue={flagged('title')}><input value={c.title} disabled={ro} onChange={(e) => set('title', e.target.value)} className={inputClass} /></Field>
          <Field label={f.urlSlug} hint={isNew ? 'ex. quiz-linux-df' : t.fixed} issue={flagged('slug')}>
            <input value={c.slug} disabled={ro || !isNew} onChange={(e) => set('slug', e.target.value)} className={cn(inputClass, 'font-mono')} />
          </Field>
          <Field label={f.platform}>
            <select value={c.platform} disabled={ro} onChange={(e) => set('platform', e.target.value as QuizContent['platform'])} className={inputClass}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label={t.linked} hint={t.linkedHint} issue={flagged('commandSlug')}>
            <input value={c.commandSlug ?? ''} disabled={ro} onChange={(e) => set('commandSlug', e.target.value || null)} className={cn(inputClass, 'font-mono')} />
          </Field>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={c.practiceOnly ?? false} disabled={ro} onChange={(e) => set('practiceOnly', e.target.checked)} />
          <span><span className="font-medium">{t.practiceOnly}</span><span className="block text-muted-foreground">{t.practiceOnlyHint}</span></span>
        </label>
      </Card>
      <Card className="space-y-4">
        <CardDescription>{t.reviewHelp}</CardDescription>
        <ListEditor<QuizQuestion>
          title={t.questions} hint={t.questionsHint}
          issue={flagged('questions')} reorder addLabel={t.addQuestion} items={c.questions} disabled={ro} empty={emptyQuestion}
          onChange={(v) => set('questions', v)}
          render={(q, upd, i) => (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{t.question(i + 1)}</span>
                {q.generatedByAi && <Badge className="bg-violet-100 text-violet-900"><Sparkles className="mr-1 size-3" aria-hidden /> {t.byAi}</Badge>}
                <select aria-label={t.type} value={q.type} disabled={ro} onChange={(e) => upd(retype(q, e.target.value as QuizQuestion['type']))} className="rounded-md border bg-background px-2 py-1 text-xs">
                  <option value="single">{t.types.single}</option>
                  <option value="multiple">{t.types.multiple}</option>
                  <option value="ordering">{t.types.ordering}</option>
                  <option value="command">{t.types.command}</option>
                </select>
                <select aria-label={f.difficulty} value={q.difficulty} disabled={ro} onChange={(e) => upd({ ...q, difficulty: e.target.value as QuizQuestion['difficulty'] })} className="rounded-md border bg-background px-2 py-1 text-xs">
                  {DIFFICULTIES.map((d) => <option key={d} value={d}>{all.labels.difficulty[d]}</option>)}
                </select>
              </div>
              <textarea aria-label={t.prompt(i + 1)} rows={2} value={q.promptMd} disabled={ro} onChange={(e) => upd({ ...q, promptMd: e.target.value })} className={inputClass} placeholder={t.promptPlaceholder} />
              {q.type === 'ordering' && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">{t.orderingHelp}</p>
                  <ol className="space-y-1">
                    {q.choices.map((ch, j) => (
                      <li key={ch.id} className="flex items-center gap-2">
                        <span className="w-6 text-right font-mono text-xs">{j + 1}.</span>
                        <input aria-label={t.step(j + 1)} value={ch.text} disabled={ro} onChange={(e) => upd(steps(q, q.choices.map((x, k) => (k === j ? e.target.value : x.text))))} className={cn(inputClass, 'mt-0')} />
                        {!ro && q.choices.length > 3 && (
                          <button type="button" className="text-xs link" aria-label={t.removeStep(j + 1)} onClick={() => upd(steps(q, q.choices.filter((_, k) => k !== j).map((x) => x.text)))}>{f.remove1}</button>
                        )}
                      </li>
                    ))}
                  </ol>
                  {!ro && q.choices.length < 6 && (
                    <button type="button" className="text-xs link" onClick={() => upd(steps(q, [...q.choices.map((x) => x.text), '']))}>{t.addStep}</button>
                  )}
                </div>
              )}
              {q.type === 'command' && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">{t.commandHelp}</p>
                  <ul className="space-y-1">
                    {q.answer.map((a, j) => (
                      <li key={j} className="flex items-center gap-2">
                        <input aria-label={t.form(j + 1)} value={a} disabled={ro} onChange={(e) => upd({ ...q, answer: q.answer.map((x, k) => (k === j ? e.target.value : x)) })} className={cn(inputClass, 'mt-0 font-mono')} />
                        {!ro && q.answer.length > 1 && (
                          <button type="button" className="text-xs link" aria-label={t.removeForm(j + 1)} onClick={() => upd({ ...q, answer: q.answer.filter((_, k) => k !== j) })}>{f.remove1}</button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {!ro && q.answer.length < 6 && (
                    <button type="button" className="text-xs link" onClick={() => upd({ ...q, answer: [...q.answer, ''] })}>{t.addForm}</button>
                  )}
                </div>
              )}
              {(q.type === 'single' || q.type === 'multiple') && (
                <>
                <ul className="space-y-1">
                  {q.choices.map((ch, j) => (
                    <li key={ch.id} className="flex items-center gap-2">
                      <input
                        type={q.type === 'single' ? 'radio' : 'checkbox'} name={`q${i}`} aria-label={t.choiceCorrect(ch.id)} disabled={ro}
                        checked={q.answer.includes(ch.id)}
                        onChange={(e) => upd({ ...q, answer: q.type === 'single' ? [ch.id] : e.target.checked ? [...q.answer, ch.id].sort() : q.answer.filter((a) => a !== ch.id) })}
                      />
                      <span className="font-mono text-xs">{ch.id}</span>
                      <input aria-label={t.choiceText(ch.id)} value={ch.text} disabled={ro} onChange={(e) => upd({ ...q, choices: q.choices.map((x, k) => (k === j ? { ...x, text: e.target.value } : x)) })} className={cn(inputClass, 'mt-0')} />
                    </li>
                  ))}
                </ul>
                {!ro && q.choices.length < 6 && (
                  <button type="button" className="text-xs link" onClick={() => upd({ ...q, choices: [...q.choices, { id: LETTERS[q.choices.length], text: '' }] })}>
                    {t.addChoice}
                  </button>
                )}
                </>
              )}
              <Field label={f.explanation} hint={t.explanationHint}>
                <textarea rows={3} value={q.explanation} disabled={ro} onChange={(e) => upd({ ...q, explanation: e.target.value })} className={inputClass} />
              </Field>
            </div>
          )}
        />
      </Card>
    </>
  );
}
