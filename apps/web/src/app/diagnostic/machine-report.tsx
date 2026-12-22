'use client';

import { useEffect, useId, useState } from 'react';
import { describeMasked } from '@sysmaster/contracts';
import { Loader2, MonitorCog } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';
import type { Locale } from '@/i18n/config';
import type { Messages } from '@/i18n/messages';
import { collectMachineReport, inDesktopApp, maskSections, reportText, type MachineReport, type MachineSection } from '@/lib/desktop';

type State =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'review'; platform: MachineReport['platform']; sections: MachineSection[]; note: string }
  | { kind: 'done'; message: string }
  | { kind: 'error'; message: string };

function maskedNote(m: Messages['diagnostic']['machine'], report: MachineReport, counts: Parameters<typeof describeMasked>[0], locale: Locale): string {
  const parts = [
    report.masked.user && m.account,
    report.masked.host && m.host,
    report.masked.mac && m.mac(report.masked.mac),
    describeMasked(counts, locale),
  ].filter(Boolean);
  return parts.length ? m.masked(parts.join(', ')) : m.nothingMasked;
}

/**
 * « Lire l'état de cette machine », dans l'application de bureau seulement : services en échec,
 * erreurs des journaux, disques, mémoire, réseau. La personne relit chaque partie, décoche ce
 * qu'elle ne veut pas partager, puis l'ajoute au journal ; rien ne part avant « Analyser ».
 */
export function MachineReportReader({ onText }: { onText: (text: string) => void }) {
  const [available, setAvailable] = useState(false);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [kept, setKept] = useState<Set<string>>(new Set());
  const helpId = useId();
  const { t, locale } = useI18n();
  const m = t.diagnostic.machine;

  // Détecté après le premier rendu : le serveur ne sait pas que la page s'ouvre dans l'application.
  useEffect(() => setAvailable(inDesktopApp()), []);
  if (!available) return null;

  async function read() {
    setState({ kind: 'reading' });
    try {
      const report = await collectMachineReport();
      if (!report) {
        setState({ kind: 'idle' });
        return;
      }
      const { sections, counts } = maskSections(report);
      setKept(new Set(sections.filter((s) => s.ok).map((s) => s.id)));
      setState({ kind: 'review', platform: report.platform, sections, note: maskedNote(m, report, counts, locale) });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error && e.message ? e.message : m.failed });
    }
  }

  function add() {
    if (state.kind !== 'review') return;
    const chosen = state.sections.filter((s) => kept.has(s.id));
    onText(reportText(state.platform, chosen));
    setState({ kind: 'done', message: m.added(chosen.length) });
  }

  const toggle = (id: string, on: boolean) =>
    setKept((k) => {
      const next = new Set(k);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="rounded-md border border-dashed p-3">
      <Button type="button" variant="outline" size="sm" disabled={state.kind === 'reading'} aria-describedby={helpId} onClick={() => void read()}>
        {state.kind === 'reading' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <MonitorCog className="size-4" aria-hidden />}
        {m.read}
      </Button>
      <p id={helpId} className="mt-1 text-xs text-muted-foreground">
        {m.help}
      </p>

      {state.kind === 'review' && (
        <div className="mt-3 space-y-2 border-t pt-3">
          <p className="text-xs">{state.note} {m.uncheck}</p>
          <ul className="space-y-2">
            {state.sections.map((s) => (
              <li key={s.id} className="rounded-md border p-2">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={kept.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} />
                  {s.title}
                  {!s.ok && <span className="text-xs font-normal text-muted-foreground">{m.incomplete}</span>}
                </label>
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-muted-foreground">{m.seeText}</summary>
                  <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2 font-mono text-xs">
                    {`$ ${s.command}\n${s.output}`}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={kept.size === 0} onClick={add}>{m.add}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setState({ kind: 'idle' })}>{m.skip}</Button>
          </div>
        </div>
      )}

      <div role="status" aria-live="polite" className="mt-1 text-xs">
        {state.kind === 'reading' && m.reading}
        {state.kind === 'done' && state.message}
      </div>
      {state.kind === 'error' && (
        <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{state.message}</p>
      )}
    </div>
  );
}
