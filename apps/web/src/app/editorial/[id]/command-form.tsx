'use client';

import { DIFFICULTIES, PLATFORMS, type CommandContent, type RiskLevel } from '@sysmaster/contracts';
import { Card, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/client';
import { cn } from '@/lib/utils';
import { Field, FormProps, inputClass, ListEditor, RiskSelect } from './form-kit';

/** Formulaire d'une fiche commande : l'ordre suit la règle « comprendre avant d'exécuter ». */
export function CommandForm({ c, set, ro, flagged, isNew }: FormProps<CommandContent>) {
  const { t: all } = useI18n();
  const f = all.editorial.form;
  const t = all.editorial.command;
  const text = (key: keyof CommandContent) => ({
    value: (c[key] as string | null) ?? '',
    disabled: ro,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value as never),
    className: inputClass,
  });
  return (
    <>
      <Card className="space-y-4">
        <CardTitle>{t.identity}</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.name} issue={flagged('name')}><input {...text('name')} placeholder="systemctl" /></Field>
          <Field label={f.urlSlug} hint={isNew ? t.slugHint : t.fixed} issue={flagged('slug')}>
            <input {...text('slug')} disabled={ro || !isNew} className={cn(inputClass, 'font-mono')} />
          </Field>
          <Field label={f.platform}>
            <select value={c.platform} disabled={ro} onChange={(e) => set('platform', e.target.value as CommandContent['platform'])} className={inputClass}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label={t.shell}><input {...text('shell')} placeholder="bash, cmd, powershell…" /></Field>
          <Field label={f.level}>
            <select value={c.difficulty} disabled={ro} onChange={(e) => set('difficulty', e.target.value as CommandContent['difficulty'])} className={inputClass}>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{all.labels.difficulty[d]}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 self-end text-sm">
            <input type="checkbox" checked={c.requiresAdmin} disabled={ro} onChange={(e) => set('requiresAdmin', e.target.checked)} />
            {t.requiresAdmin}
          </label>
        </div>
        <Field label={t.summary} hint={t.summaryHint} issue={flagged('summary')}><input {...text('summary')} /></Field>
        <Field label={t.syntax} issue={flagged('syntax')}><input {...text('syntax')} className={cn(inputClass, 'font-mono')} /></Field>
      </Card>

      <Card className="space-y-4">
        <CardTitle>{t.understand}</CardTitle>
        <Field label={t.why} hint={t.whyHint} issue={flagged('why')}><textarea rows={3} {...text('why')} /></Field>
        <Field label={t.when} hint={t.whenHint} issue={flagged('whenToUse')}><textarea rows={3} {...text('whenToUse')} /></Field>
        <Field label={t.context} hint={t.contextHint} issue={flagged('context')}><textarea rows={2} {...text('context')} /></Field>
        <Field label={t.history}><textarea rows={2} {...text('history')} /></Field>
        <Field label={t.internals}><textarea rows={3} {...text('internals')} /></Field>
      </Card>

      <Card className="space-y-5">
        <CardTitle>{t.risks}</CardTitle>
        <Field label={t.sheetRisk} hint={t.sheetRiskHint} issue={flagged('riskLevel')}>
          <RiskSelect value={c.riskLevel} disabled={ro} onChange={(v) => set('riskLevel', v)} />
        </Field>
        <ListEditor
          title={t.describedRisks} hint={t.describedRisksHint} issue={flagged('risks')}
          items={c.risks} disabled={ro} empty={{ level: 'none' as RiskLevel, text: '' }} onChange={(v) => set('risks', v)}
          render={(r, upd) => (
            <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
              <RiskSelect value={r.level} disabled={ro} onChange={(level) => upd({ ...r, level })} />
              <input aria-label={t.riskText} value={r.text} disabled={ro} onChange={(e) => upd({ ...r, text: e.target.value })} className={inputClass} />
            </div>
          )}
        />
        <ListEditor
          title={t.commonErrors} hint={t.commonErrorsHint} issue={flagged('commonErrors')}
          items={c.commonErrors} disabled={ro} empty={{ error: '', cause: '', fix: '' }} onChange={(v) => set('commonErrors', v)}
          render={(e, upd) => (
            <>
              <input aria-label={t.error} placeholder={t.error} value={e.error} disabled={ro} onChange={(x) => upd({ ...e, error: x.target.value })} className={cn(inputClass, 'font-mono')} />
              <input aria-label={t.cause} placeholder={t.cause} value={e.cause} disabled={ro} onChange={(x) => upd({ ...e, cause: x.target.value })} className={inputClass} />
              <input aria-label={t.fix} placeholder={t.fix} value={e.fix} disabled={ro} onChange={(x) => upd({ ...e, fix: x.target.value })} className={inputClass} />
            </>
          )}
        />
        <ListEditor
          title={t.bestPractices} hint={t.bestPracticesHint} items={c.bestPractices} disabled={ro} empty="" onChange={(v) => set('bestPractices', v)}
          render={(b, upd) => <input aria-label={t.bestPractice} value={b} disabled={ro} onChange={(e) => upd(e.target.value)} className={inputClass} />}
        />
      </Card>

      <Card className="space-y-5">
        <CardTitle>{t.usage}</CardTitle>
        <ListEditor
          title={t.parameters} hint={t.parametersHint}
          items={c.parameters} disabled={ro} empty={{ flag: '', description: '', riskLevel: 'none' as RiskLevel }} onChange={(v) => set('parameters', v)}
          render={(p, upd) => (
            <div className="grid gap-2 sm:grid-cols-[8rem_1fr_10rem]">
              <input aria-label={t.option} placeholder="--now" value={p.flag} disabled={ro} onChange={(e) => upd({ ...p, flag: e.target.value })} className={cn(inputClass, 'font-mono')} />
              <input aria-label={f.description} value={p.description} disabled={ro} onChange={(e) => upd({ ...p, description: e.target.value })} className={inputClass} />
              <RiskSelect value={p.riskLevel} disabled={ro} onChange={(riskLevel) => upd({ ...p, riskLevel })} />
            </div>
          )}
        />
        <ListEditor
          title={t.examples} hint={t.examplesHint} issue={flagged('examples')}
          items={c.examples} disabled={ro} empty={{ title: '', code: '', explanation: '', isRealCase: false }} onChange={(v) => set('examples', v)}
          render={(x, upd) => (
            <>
              <input aria-label={t.exampleTitle} placeholder={f.title} value={x.title} disabled={ro} onChange={(e) => upd({ ...x, title: e.target.value })} className={inputClass} />
              <textarea aria-label={t.codeLabel} rows={2} placeholder={t.codePlaceholder} value={x.code} disabled={ro} onChange={(e) => upd({ ...x, code: e.target.value })} className={cn(inputClass, 'font-mono')} />
              <textarea aria-label={f.explanation} rows={2} placeholder={t.explanationPlaceholder} value={x.explanation} disabled={ro} onChange={(e) => upd({ ...x, explanation: e.target.value })} className={inputClass} />
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={x.isRealCase} disabled={ro} onChange={(e) => upd({ ...x, isRealCase: e.target.checked })} /> {t.realCase}
              </label>
            </>
          )}
        />
        <ListEditor
          title={t.alternatives} hint={t.alternativesHint} issue={flagged('alternatives')}
          items={c.alternatives} disabled={ro} empty={{ slug: '', note: '' }} onChange={(v) => set('alternatives', v)}
          render={(a, upd) => (
            <div className="grid gap-2 sm:grid-cols-[14rem_1fr]">
              <input aria-label={t.alternativeSlug} placeholder="linux-journalctl" value={a.slug} disabled={ro} onChange={(e) => upd({ ...a, slug: e.target.value })} className={cn(inputClass, 'font-mono')} />
              <input aria-label={t.alternativeWhen} value={a.note} disabled={ro} onChange={(e) => upd({ ...a, note: e.target.value })} className={inputClass} />
            </div>
          )}
        />
        <ListEditor
          title={t.sources} hint={t.sourcesHint} issue={flagged('sources')}
          items={c.sources} disabled={ro} empty={{ title: '', url: '', publisher: '' }} onChange={(v) => set('sources', v)}
          render={(s, upd) => (
            <div className="grid gap-2 sm:grid-cols-3">
              <input aria-label={f.title} placeholder={f.title} value={s.title} disabled={ro} onChange={(e) => upd({ ...s, title: e.target.value })} className={inputClass} />
              <input aria-label={t.url} placeholder="https://…" value={s.url} disabled={ro} onChange={(e) => upd({ ...s, url: e.target.value })} className={inputClass} />
              <input aria-label={t.publisher} placeholder="Microsoft, man7.org…" value={s.publisher} disabled={ro} onChange={(e) => upd({ ...s, publisher: e.target.value })} className={inputClass} />
            </div>
          )}
        />
      </Card>

    </>
  );
}
