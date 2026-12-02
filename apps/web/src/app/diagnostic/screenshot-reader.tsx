'use client';

import { useId, useState } from 'react';
import { describeMasked } from '@sysmaster/contracts';
import { ImageUp, Loader2 } from 'lucide-react';
import { readScreenshot, SCREENSHOT_MAX_BYTES, SCREENSHOT_TYPES } from '@/lib/ocr';

type State =
  | { kind: 'idle' }
  | { kind: 'reading'; percent: number }
  | { kind: 'done'; message: string; warning?: string }
  | { kind: 'error'; message: string };

/**
 * « Lire une capture d'écran » : le texte du message d'erreur est lu dans le navigateur puis ajouté
 * au champ du journal, où l'apprenant le relit et le corrige avant d'analyser. L'image n'est jamais envoyée.
 */
export function ScreenshotReader({ onText }: { onText: (text: string) => void }) {
  const inputId = useId();
  const helpId = useId();
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function read(file: File) {
    if (!SCREENSHOT_TYPES.includes(file.type)) {
      setState({ kind: 'error', message: 'Format non pris en charge : choisissez une image PNG, JPEG, WebP ou BMP.' });
      return;
    }
    if (file.size > SCREENSHOT_MAX_BYTES) {
      setState({ kind: 'error', message: 'Image trop lourde (10 Mo au plus) : recadrez la capture sur le message d’erreur.' });
      return;
    }
    setState({ kind: 'reading', percent: 0 });
    try {
      const r = await readScreenshot(file, (ratio) => setState({ kind: 'reading', percent: Math.round(ratio * 100) }));
      if (!r.text) {
        setState({ kind: 'error', message: 'Aucun texte lisible sur cette image. Recadrez sur le message, ou recopiez-le.' });
        return;
      }
      onText(r.text);
      const masked = describeMasked(r.counts);
      setState({
        kind: 'done',
        message: `Texte ajouté à l’extrait de journal : relisez-le avant d’analyser.${masked ? ` Masqué : ${masked}.` : ''}`,
        warning: r.confidence < 60 ? 'Lecture incertaine : corrigez les mots mal lus, surtout les codes d’erreur.' : undefined,
      });
    } catch {
      setState({ kind: 'error', message: 'La lecture a échoué dans ce navigateur. Recopiez le message d’erreur à la main.' });
    }
  }

  const reading = state.kind === 'reading';
  return (
    <div className="rounded-md border border-dashed p-3">
      <label
        htmlFor={inputId}
        className={`inline-flex items-center gap-2 text-sm font-medium ${reading ? 'opacity-60' : 'cursor-pointer underline-offset-4 hover:underline'}`}
      >
        {reading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
        Lire une capture d&apos;écran
      </label>
      <input
        id={inputId}
        type="file"
        accept={SCREENSHOT_TYPES.join(',')}
        aria-describedby={helpId}
        disabled={reading}
        className="mt-2 block w-full rounded-md text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1 file:text-xs"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // même fichier choisi deux fois : on relit
          if (file) void read(file);
        }}
      />
      <p id={helpId} className="mt-1 text-xs text-muted-foreground">
        Le texte est lu dans votre navigateur : l&apos;image n&apos;est jamais envoyée. Les e-mails, mots de passe et
        jetons repérés sont masqués.
      </p>
      <div role="status" aria-live="polite" className="mt-1 text-xs">
        {state.kind === 'reading' && `Lecture de la capture… ${state.percent} %`}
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
