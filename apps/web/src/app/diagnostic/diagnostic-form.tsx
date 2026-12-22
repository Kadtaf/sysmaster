'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { Loader2 } from 'lucide-react';
import type { AnalyzeResponse, SymptomDto } from '@sysmaster/contracts';
import { RiskBadge } from '@/components/risk-badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/client';
import { localeHeader, publicApiBase } from '@/lib/api-base';
import { MachineReportReader } from './machine-report';
import { ScreenshotReader } from './screenshot-reader';
import { SessionFeedback } from './session-feedback';

/**
 * Plateformes que le moteur de diagnostic connaît, avec un exemple réel pour chacune. Les exemples restent
 * en français dans toutes les langues : le repérage par mots-clés lit le français (les libellés sont traduits).
 */
const PLATFORMS = [
  {
    value: 'windows',
    example: 'Mon PC redémarre seul, surtout quand je joue, et les ventilateurs font beaucoup de bruit.',
    exampleName: 'Mon PC redémarre seul',
  },
  {
    value: 'linux',
    example: 'nginx ne démarre plus depuis que j’ai modifié la configuration.',
    exampleName: 'nginx ne démarre plus',
  },
  {
    value: 'docker',
    example: 'Depuis la nouvelle version de l’image, le conteneur redémarre en boucle.',
    exampleName: 'Le conteneur redémarre en boucle',
  },
] as const;
type Platform = (typeof PLATFORMS)[number]['value'];

export function DiagnosticForm() {
  const { data: session } = useSession();
  const { locale, t } = useI18n();
  const d = t.diagnostic;
  const [platform, setPlatform] = useState<Platform>('windows');
  const current = { ...PLATFORMS.find((p) => p.value === platform)!, ...d.platforms[platform] };
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState('');
  const [symptoms, setSymptoms] = useState<SymptomDto[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [useAi, setUseAi] = useState(false);
  const signedIn = Boolean(session?.accessToken);

  useEffect(() => {
    // Changer de plateforme repart de zéro : les symptômes et les causes ne sont pas les mêmes.
    setSymptoms([]);
    setSelected([]);
    setResult(null);
    fetch(`${publicApiBase}/diagnostic/symptoms?platform=${platform}`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setSymptoms)
      .catch(() => setError(d.apiDown));
  }, [platform, d.apiDown]);

  async function analyze(extraSymptoms: string[] = []) {
    setLoading(true);
    setError(null);
    const allSelected = [...new Set([...selected, ...extraSymptoms])];
    setSelected(allSelected);
    try {
      const res = await fetch(`${publicApiBase}/diagnostic/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...localeHeader(),
          // Connecté : le diagnostic rejoint l'historique de l'utilisateur. Anonyme : il reste possible.
          ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        },
        body: JSON.stringify({
          platform, description, symptoms: allSelected, evidence: evidence || undefined, useAi: useAi && signedIn,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(Array.isArray(body.message) ? body.message.join(' ') : body.message);
      setResult(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : d.unknownError);
    } finally {
      setLoading(false);
    }
  }

  const toggle = (code: string) =>
    setSelected((s) => (s.includes(code) ? s.filter((c) => c !== code) : [...s, code]));

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_3fr]">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void analyze();
        }}
      >
        <fieldset>
          <legend className="text-sm font-medium">{d.platformLegend}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PLATFORMS.map((p) => (
              <label
                key={p.value}
                className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring ${platform === p.value ? 'border-primary bg-primary text-primary-foreground' : ''}`}
              >
                <input
                  type="radio"
                  name="platform"
                  value={p.value}
                  className="sr-only"
                  checked={platform === p.value}
                  onChange={() => setPlatform(p.value)}
                />
                {d.platforms[p.value].label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="desc" className="text-sm font-medium">{d.whatHappens}</label>
          <textarea
            id="desc"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={current.example}
            className="mt-1 w-full rounded-md border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button type="button" className="mt-1 text-xs link" onClick={() => setDescription(current.example)}>
            {d.useExample(current.exampleName)}
          </button>
        </div>

        {symptoms.length > 0 && (
          <fieldset>
            <legend className="text-sm font-medium">{d.symptomsLegend(current.short)}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {symptoms.map((s) => (
                <label
                  key={s.code}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring ${selected.includes(s.code) ? 'border-primary bg-primary text-primary-foreground' : ''}`}
                >
                  <input type="checkbox" className="sr-only" checked={selected.includes(s.code)} onChange={() => toggle(s.code)} />
                  {s.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div>
          <label htmlFor="evidence" className="text-sm font-medium">{d.evidenceLabel}</label>
          <textarea
            id="evidence"
            rows={3}
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            placeholder={current.evidence}
            className="mt-1 w-full rounded-md border bg-card p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <p className="mt-1 text-xs text-muted-foreground">{d.noSecrets}</p>
        </div>

        <ScreenshotReader
          platform={platform}
          token={session?.accessToken}
          onText={(text) => setEvidence((e) => [e.trim(), text].filter(Boolean).join('\n\n'))}
        />

        <MachineReportReader onText={(text) => setEvidence((e) => [e.trim(), text].filter(Boolean).join('\n\n'))} />

        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={useAi && signedIn}
            disabled={!signedIn}
            onChange={(e) => setUseAi(e.target.checked)}
          />
          <span>
            {d.useAi}
            <span className="block text-xs text-muted-foreground">
              {signedIn ? d.useAiHelp : d.useAiSignIn}
            </span>
          </span>
        </label>

        <Button type="submit" disabled={loading}>
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />} {d.analyze}
        </Button>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </form>

      <div aria-live="polite">
        {result && (
          <div className="space-y-4">
            <Card>
              <CardTitle>{d.confidence(Math.round(result.confidence * 100))}</CardTitle>
              <CardDescription>
                {d.detected}{result.detectedSymptoms.map((s) => s.label).join(', ') || d.none}
                {result.extraction.method === 'ai' ? d.byAi : ''}.
                {result.matchedEvidence.length > 0 && d.evidenceFound(result.matchedEvidence.map((e) => e.name).join(', '))}
              </CardDescription>
              {result.extraction.note && <p className="mt-2 text-xs text-amber-700">{result.extraction.note}</p>}
              {result.extraction.quotes.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm">
                  {result.extraction.quotes.map((q) => (
                    <li key={q.code}>
                      <span className="font-medium">{q.label}</span>
                      <span className="text-muted-foreground"> : « {q.quote} » ({q.source === 'evidence' ? d.sourceLog : d.sourceDescription})</span>
                    </li>
                  ))}
                </ul>
              )}
              {result.extraction.logFindings.length > 0 && (
                <details className="mt-3 text-sm" open>
                  <summary className="cursor-pointer font-medium">{d.logLines}</summary>
                  <ul className="mt-2 space-y-2">
                    {result.extraction.logFindings.map((f) => (
                      <li key={f.quote}>
                        <code className="block rounded bg-muted px-2 py-1 font-mono text-xs">{f.quote}</code>
                        <span className="text-muted-foreground">{f.summary}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {result.clarifyingQuestions.length > 0 && (
                <div className="mt-4">
                  <p className="text-sm font-medium">{d.refine}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {result.clarifyingQuestions.map((q) => (
                      <Button key={q.symptom} variant="outline" size="sm" onClick={() => analyze([q.symptom])}>
                        {q.question}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            <AnimatePresence initial={false}>
              {result.hypotheses.map((h, i) => (
                <motion.div key={h.cause} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <Card>
                    <div className="flex items-baseline justify-between gap-4">
                      <CardTitle>{i + 1}. {h.label}</CardTitle>
                      <span className="font-mono text-lg font-semibold">{new Intl.NumberFormat(locale, { style: 'percent' }).format(Math.round(h.probability * 100) / 100)}</span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-muted" role="presentation">
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${h.probability * 100}%` }} />
                    </div>
                    <p className="mt-3 text-sm">{h.explanation}</p>
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer font-medium">{d.whyRanking}</summary>
                      <ul className="mt-2 list-disc space-y-1 pl-6 text-muted-foreground">
                        {h.reasoning.map((r) => <li key={r}>{r}</li>)}
                      </ul>
                    </details>
                    {h.actionPlan.length > 0 && (
                      <ol className="mt-4 space-y-2 text-sm">
                        {h.actionPlan.map((s, n) => (
                          <li key={s.step} className="rounded-md border p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium">{n + 1}. {s.step}</span>
                              <RiskBadge level={s.risk} />
                            </div>
                            <p className="mt-1 text-muted-foreground">{d.why}{s.why}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
            {result.sessionId && result.hypotheses.length > 0 && (
              <Card>
                <CardTitle>{d.afterTrying}</CardTitle>
                <div className="mt-3">
                  <SessionFeedback
                    key={result.sessionId}
                    sessionId={result.sessionId}
                    hypotheses={result.hypotheses.slice(0, 3).map((h) => ({ cause: h.cause, label: h.label }))}
                    token={session?.accessToken}
                  />
                </div>
                {signedIn && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {d.notTriedYet}<Link href="/diagnostic/historique" className="link">{d.historyLink}</Link>.
                  </p>
                )}
              </Card>
            )}
            {result.hypotheses.length === 0 && (
              <Card>
                <CardTitle>{d.noSymptomTitle}</CardTitle>
                <CardDescription>{d.noSymptomText}</CardDescription>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
