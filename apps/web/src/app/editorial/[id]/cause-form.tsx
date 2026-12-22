'use client';

import { PLATFORMS, type CauseContent, type SimulationDto } from '@sysmaster/contracts';
import { useSession } from 'next-auth/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { publicApiBase } from '@/lib/api-base';
import { INTL_LOCALE } from '@/i18n/config';
import { useI18n } from '@/i18n/client';
import { cn } from '@/lib/utils';
import { Field, FormProps, inputClass, LinesInput, ListEditor, RiskSelect } from './form-kit';

type Step = CauseContent['actionPlan'][number];
type Rule = CauseContent['rules'][number];
type Pattern = CauseContent['evidencePatterns'][number];
type NewSymptom = CauseContent['newSymptoms'][number];
const SOURCES: Pattern['source'][] = ['windows_event', 'syslog', 'journald', 'docker', 'postgresql', 'nginx', 'apache', 'macos_log', 'screenshot_ocr'];

const pct = (p: number, locale: string) => (locale === 'en' ? `${Math.round(p * 100)}%` : `${Math.round(p * 100)} %`);

/** Formulaire d'une cause de diagnostic. Les probabilités sont montrées en pourcentage. */
export function CauseForm({ c, set, ro, flagged, isNew }: FormProps<CauseContent>) {
  const { t: all, locale } = useI18n();
  const f = all.editorial.form;
  const t = all.editorial.cause;
  return (
    <>
      <Card className="space-y-4">
        <CardTitle>{t.title}</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.label} issue={flagged('label')}><input value={c.label} disabled={ro} onChange={(e) => set('label', e.target.value)} className={inputClass} /></Field>
          <Field label={f.code} hint={isNew ? 'ex. failing_psu' : t.fixed} issue={flagged('code')}>
            <input value={c.code} disabled={ro || !isNew} onChange={(e) => set('code', e.target.value)} className={cn(inputClass, 'font-mono')} />
          </Field>
          <Field label={f.platform}>
            <select value={c.platform} disabled={ro} onChange={(e) => set('platform', e.target.value as CauseContent['platform'])} className={inputClass}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label={t.prior(pct(c.prior, locale))} hint={t.priorHint}>
            <input type="range" min={0.01} max={0.9} step={0.01} value={c.prior} disabled={ro} onChange={(e) => set('prior', Number(e.target.value))} className="mt-2 w-full" />
          </Field>
        </div>
        <Field label={f.explanation} hint={t.explanationHint} issue={flagged('explanation')}>
          <textarea rows={3} value={c.explanation} disabled={ro} onChange={(e) => set('explanation', e.target.value)} className={inputClass} />
        </Field>
      </Card>

      <Card className="space-y-5">
        <ListEditor<Step>
          title={t.plan} hint={t.planHint} issue={flagged('actionPlan')} reorder
          items={c.actionPlan} disabled={ro} empty={{ step: '', why: '', risk: 'none', commandSlug: null }} onChange={(v) => set('actionPlan', v)}
          render={(s, upd, i) => (
            <>
              <input aria-label={t.step(i + 1)} placeholder={t.stepPlaceholder} value={s.step} disabled={ro} onChange={(e) => upd({ ...s, step: e.target.value })} className={inputClass} />
              <input aria-label={t.stepWhy(i + 1)} placeholder={t.why} value={s.why} disabled={ro} onChange={(e) => upd({ ...s, why: e.target.value })} className={inputClass} />
              <div className="grid gap-2 sm:grid-cols-2">
                <RiskSelect value={s.risk} disabled={ro} onChange={(risk) => upd({ ...s, risk })} label={t.stepRisk(i + 1)} />
                <input aria-label={t.stepSheet(i + 1)} placeholder={t.stepSheetPlaceholder} value={s.commandSlug ?? ''} disabled={ro}
                  onChange={(e) => upd({ ...s, commandSlug: e.target.value || null })} className={cn(inputClass, 'font-mono')} />
              </div>
            </>
          )}
        />
        <ListEditor<Rule>
          title={t.rules}
          hint={t.rulesHint} issue={flagged('rules')}
          items={c.rules} disabled={ro} empty={{ symptom: '', likelihood: 0.5, rationale: '' }} onChange={(v) => set('rules', v)}
          render={(r, upd, i) => (
            <>
              <div className="grid gap-2 sm:grid-cols-[14rem_1fr]">
                <input aria-label={t.ruleSymptom(i + 1)} placeholder={t.symptomPlaceholder} value={r.symptom} disabled={ro} onChange={(e) => upd({ ...r, symptom: e.target.value })} className={cn(inputClass, 'font-mono')} />
                <label className="flex items-center gap-2 text-sm">
                  <input aria-label={t.ruleProbability(i + 1)} type="range" min={0.01} max={0.99} step={0.01} value={r.likelihood} disabled={ro}
                    onChange={(e) => upd({ ...r, likelihood: Number(e.target.value) })} className="flex-1" />
                  <span className="w-12 text-right font-mono">{pct(r.likelihood, locale)}</span>
                </label>
              </div>
              <input aria-label={t.ruleRationale(i + 1)} placeholder={t.rationalePlaceholder} value={r.rationale} disabled={ro}
                onChange={(e) => upd({ ...r, rationale: e.target.value })} className={inputClass} />
            </>
          )}
        />
        <ListEditor<NewSymptom>
          title={t.newSymptoms} hint={t.newSymptomsHint} issue={flagged('newSymptoms')}
          items={c.newSymptoms} disabled={ro} empty={{ code: '', label: '', synonyms: [] }} onChange={(v) => set('newSymptoms', v)}
          render={(s, upd, i) => (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <input aria-label={t.newCode(i + 1)} placeholder={t.symptomPlaceholder} value={s.code} disabled={ro} onChange={(e) => upd({ ...s, code: e.target.value })} className={cn(inputClass, 'font-mono')} />
                <input aria-label={t.newLabel(i + 1)} placeholder={t.labelPlaceholder} value={s.label} disabled={ro} onChange={(e) => upd({ ...s, label: e.target.value })} className={inputClass} />
              </div>
              <LinesInput label={t.newSynonyms(i + 1)} value={s.synonyms} disabled={ro} onChange={(synonyms) => upd({ ...s, synonyms })} rows={2} />
            </>
          )}
        />
        <ListEditor<Pattern>
          title={t.patterns} hint={t.patternsHint} issue={flagged('evidencePatterns')}
          items={c.evidencePatterns} disabled={ro} empty={{ name: '', source: 'windows_event', pattern: '', boost: 2 }} onChange={(v) => set('evidencePatterns', v)}
          render={(p, upd, i) => (
            <div className="grid gap-2 sm:grid-cols-[1fr_10rem_1fr_6rem]">
              <input aria-label={t.patternName(i + 1)} placeholder={f.name} value={p.name} disabled={ro} onChange={(e) => upd({ ...p, name: e.target.value })} className={inputClass} />
              <select aria-label={t.patternSource(i + 1)} value={p.source} disabled={ro} onChange={(e) => upd({ ...p, source: e.target.value as Pattern['source'] })} className={inputClass}>
                {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input aria-label={t.patternRegex(i + 1)} placeholder="Kernel-Power|Event ID 41" value={p.pattern} disabled={ro} onChange={(e) => upd({ ...p, pattern: e.target.value })} className={cn(inputClass, 'font-mono')} />
              <input aria-label={t.patternBoost(i + 1)} type="number" min={0.1} max={50} step={0.1} value={p.boost} disabled={ro} onChange={(e) => upd({ ...p, boost: Number(e.target.value) })} className={inputClass} />
            </div>
          )}
        />
      </Card>
    </>
  );
}

/** Rejoue les cas de référence avec la version enregistrée du brouillon. */
export function SimulationPanel({ revisionId, savedAt }: { revisionId: string; savedAt: string }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.editorial.simulation;
  const [sim, setSim] = useState<SimulationDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${publicApiBase}/editorial/revisions/${revisionId}/simulation`, {
        headers: { 'Accept-Language': locale, ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}) },
      });
      if (!res.ok) throw new Error(t.httpError(res.status));
      setSim(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setLoading(false);
    }
  };
  const rank = (r: number | null) => (r === null ? t.absent : t.rank(r));
  return (
    <Card className="space-y-3">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.help(new Date(savedAt).toLocaleString(INTL_LOCALE[locale]))}</CardDescription>
      <Button type="button" variant="outline" onClick={() => void run()} disabled={loading}>{loading ? t.running : t.run}</Button>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {sim && (
        <>
          <p className={cn('text-sm font-medium', sim.regressions ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300')}>
            {t.summary(sim.regressions, sim.improvements, sim.cases.length)}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr><th className="py-1 pr-3">{t.case}</th><th className="pr-3">{t.expected}</th><th className="pr-3">{t.before}</th><th>{t.after}</th></tr>
              </thead>
              <tbody>
                {sim.cases.map((r) => (
                  <tr key={r.name} className={cn('border-t', r.regression && 'bg-red-50 dark:bg-red-950/40', r.improvement && 'bg-emerald-50 dark:bg-emerald-950/40')}>
                    <td className="py-1 pr-3">{r.name}</td>
                    <td className="pr-3">{r.expected.label}</td>
                    <td className="pr-3 font-mono">{rank(r.before.expectedRank)} · {pct(r.before.expectedProbability, locale)}</td>
                    <td className="font-mono">{rank(r.after.expectedRank)} · {pct(r.after.expectedProbability, locale)}{r.regression ? ' ⚠' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
