'use client';

import { useId, useState } from 'react';
import { describeMasked, type ScreenshotReadingDto } from '@sysmaster/contracts';
import { ImageUp, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';
import { localeHeader, publicApiBase } from '@/lib/api-base';
import { prepareForVision, readScreenshot, SCREENSHOT_MAX_BYTES, SCREENSHOT_TYPES } from '@/lib/ocr';

type State =
  | { kind: 'idle' }
  | { kind: 'reading'; percent: number }
  | { kind: 'sending' }
  | { kind: 'done'; message: string; warning?: string }
  | { kind: 'error'; message: string };


/**
 * « Lire une capture d'écran » : le texte du message d'erreur est lu dans le navigateur puis ajouté
 * au champ du journal, où l'apprenant le relit et le corrige avant d'analyser. L'image n'est pas envoyée.
 * Ensuite, et seulement si la personne connectée le demande, la capture peut être lue par l'IA
 * (vision) : utile quand le message n'est pas du texte (écran bleu, icône) ou que la lecture locale échoue.
 */
export function ScreenshotReader({ onText, token, platform }: { onText: (text: string) => void; token?: string; platform: string }) {
  const inputId = useId();
  const { t, locale } = useI18n();
  const s = t.diagnostic.screenshot;
  const maskedNote = (counts: Record<string, number>) => {
    const masked = describeMasked(counts, locale);
    return masked ? s.masked(masked) : '';
  };
  const helpId = useId();
  const aiHelpId = useId();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [file, setFile] = useState<File | null>(null);

  async function read(picked: File) {
    setFile(null);
    if (!SCREENSHOT_TYPES.includes(picked.type)) {
      setState({ kind: 'error', message: s.badFormat });
      return;
    }
    if (picked.size > SCREENSHOT_MAX_BYTES) {
      setState({ kind: 'error', message: s.tooBig });
      return;
    }
    setFile(picked);
    setState({ kind: 'reading', percent: 0 });
    try {
      const r = await readScreenshot(picked, (ratio) => setState({ kind: 'reading', percent: Math.round(ratio * 100) }));
      if (!r.text) {
        setState({ kind: 'error', message: s.noText });
        return;
      }
      onText(`${s.ocrHeader}\n${r.text}`);
      setState({
        kind: 'done',
        message: `${s.added}${maskedNote(r.counts)}`,
        warning: r.confidence < 60 ? s.uncertain : undefined,
      });
    } catch {
      setState({ kind: 'error', message: s.failed });
    }
  }

  async function askAi() {
    if (!file || !token) return;
    setState({ kind: 'sending' });
    try {
      const image = await prepareForVision(file);
      const form = new FormData();
      form.append('platform', platform);
      form.append('image', image, image.type === 'image/png' ? 'capture.png' : 'capture.jpg');
      const res = await fetch(`${publicApiBase}/diagnostic/screenshot`, {
        method: 'POST',
        headers: { ...localeHeader(), Authorization: `Bearer ${token}` },
        body: form,
      });
      const body = (await res.json()) as ScreenshotReadingDto & { message?: string | string[] };
      if (!res.ok) throw new Error(Array.isArray(body.message) ? body.message.join(' ') : body.message);
      if (!body.isScreenshot) {
        setState({ kind: 'error', message: s.notScreenshot });
        return;
      }
      onText([s.aiHeader, body.description, body.visibleText].filter(Boolean).join('\n'));
      setFile(null); // une seule lecture par l'IA pour une même image
      setState({
        kind: 'done',
        message: `${s.aiAdded}${maskedNote(body.masked)}${s.remaining(body.remainingToday)}`,
      });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error && e.message ? e.message : s.aiFailed });
    }
  }

  const busy = state.kind === 'reading' || state.kind === 'sending';
  return (
    <div className="rounded-md border border-dashed p-3">
      <label
        htmlFor={inputId}
        className={`inline-flex items-center gap-2 text-sm font-medium ${busy ? 'opacity-60' : 'cursor-pointer underline-offset-4 hover:underline'}`}
      >
        {state.kind === 'reading' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
        {s.read}
      </label>
      <input
        id={inputId}
        type="file"
        accept={SCREENSHOT_TYPES.join(',')}
        aria-describedby={helpId}
        disabled={busy}
        className="mt-2 block w-full rounded-md text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1 file:text-xs"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = ''; // même fichier choisi deux fois : on relit
          if (picked) void read(picked);
        }}
      />
      <p id={helpId} className="mt-1 text-xs text-muted-foreground">
        {s.help}
      </p>

      {file && state.kind !== 'reading' && (
        <div className="mt-3 border-t pt-3">
          <p className="text-xs">
            {s.aiOffer}
          </p>
          {token ? (
            <>
              <p id={aiHelpId} className="mt-1 text-xs text-muted-foreground">
                {s.aiWarning}
              </p>
              <Button type="button" variant="outline" size="sm" className="mt-2" disabled={busy} aria-describedby={aiHelpId} onClick={() => void askAi()}>
                {state.kind === 'sending' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
                {s.aiButton}
              </Button>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">{s.aiSignIn}</p>
          )}
        </div>
      )}

      <div role="status" aria-live="polite" className="mt-1 text-xs">
        {state.kind === 'reading' && s.reading(state.percent)}
        {state.kind === 'sending' && s.aiReading}
        {state.kind === 'done' && (
          <>
            {state.message}
            {state.warning && <span className="block font-medium text-amber-700 dark:text-amber-400">{state.warning}</span>}
          </>
        )}
      </div>
      {state.kind === 'error' && (
        <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
          {state.message}
        </p>
      )}
    </div>
  );
}
