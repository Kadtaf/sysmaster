'use client';

import { useId, useState } from 'react';
import { describeMasked, type ScreenshotReadingDto } from '@sysmaster/contracts';
import { ImageUp, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { publicApiBase } from '@/lib/api';
import { prepareForVision, readScreenshot, SCREENSHOT_MAX_BYTES, SCREENSHOT_TYPES } from '@/lib/ocr';

type State =
  | { kind: 'idle' }
  | { kind: 'reading'; percent: number }
  | { kind: 'sending' }
  | { kind: 'done'; message: string; warning?: string }
  | { kind: 'error'; message: string };

const maskedNote = (counts: Record<string, number>) => {
  const masked = describeMasked(counts);
  return masked ? ` Masqué : ${masked}.` : '';
};

/**
 * « Lire une capture d'écran » : le texte du message d'erreur est lu dans le navigateur puis ajouté
 * au champ du journal, où l'apprenant le relit et le corrige avant d'analyser. L'image n'est pas envoyée.
 * Ensuite, et seulement si la personne connectée le demande, la capture peut être lue par l'IA
 * (vision) : utile quand le message n'est pas du texte (écran bleu, icône) ou que la lecture locale échoue.
 */
export function ScreenshotReader({ onText, token, platform }: { onText: (text: string) => void; token?: string; platform: string }) {
  const inputId = useId();
  const helpId = useId();
  const aiHelpId = useId();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [file, setFile] = useState<File | null>(null);

  async function read(picked: File) {
    setFile(null);
    if (!SCREENSHOT_TYPES.includes(picked.type)) {
      setState({ kind: 'error', message: 'Format non pris en charge : choisissez une image PNG, JPEG, WebP ou BMP.' });
      return;
    }
    if (picked.size > SCREENSHOT_MAX_BYTES) {
      setState({ kind: 'error', message: 'Image trop lourde (10 Mo au plus) : recadrez la capture sur le message d’erreur.' });
      return;
    }
    setFile(picked);
    setState({ kind: 'reading', percent: 0 });
    try {
      const r = await readScreenshot(picked, (ratio) => setState({ kind: 'reading', percent: Math.round(ratio * 100) }));
      if (!r.text) {
        setState({ kind: 'error', message: 'Aucun texte lisible sur cette image. Recadrez sur le message, recopiez-le, ou faites lire la capture par l’IA.' });
        return;
      }
      onText(`--- Texte lu sur une capture d'écran ---\n${r.text}`);
      setState({
        kind: 'done',
        message: `Texte ajouté à l’extrait de journal : relisez-le avant d’analyser.${maskedNote(r.counts)}`,
        warning: r.confidence < 60 ? 'Lecture incertaine : corrigez les mots mal lus, surtout les codes d’erreur.' : undefined,
      });
    } catch {
      setState({ kind: 'error', message: 'La lecture a échoué dans ce navigateur. Recopiez le message d’erreur à la main.' });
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
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const body = (await res.json()) as ScreenshotReadingDto & { message?: string | string[] };
      if (!res.ok) throw new Error(Array.isArray(body.message) ? body.message.join(' ') : body.message);
      if (!body.isScreenshot) {
        setState({ kind: 'error', message: 'Selon l’IA, cette image n’est pas une capture d’écran : rien n’a été ajouté.' });
        return;
      }
      onText(['--- Capture lue par l’IA ---', body.description, body.visibleText].filter(Boolean).join('\n'));
      setFile(null); // une seule lecture par l'IA pour une même image
      setState({
        kind: 'done',
        message: `Lecture de l’IA ajoutée à l’extrait de journal : relisez-la avant d’analyser.${maskedNote(body.masked)} Il vous reste ${body.remainingToday} demande(s) à l’IA aujourd’hui.`,
      });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error && e.message ? e.message : 'La lecture par l’IA a échoué.' });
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
        Lire une capture d&apos;écran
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
        Le texte est lu dans votre navigateur : l&apos;image n&apos;est pas envoyée. Les e-mails, mots de passe et jetons
        repérés sont masqués.
      </p>

      {file && state.kind !== 'reading' && (
        <div className="mt-3 border-t pt-3">
          <p className="text-xs">
            Texte incomplet, ou message sans texte (écran bleu, icône d&apos;erreur) ? L&apos;IA peut lire et décrire la capture.
          </p>
          {token ? (
            <>
              <p id={aiHelpId} className="mt-1 text-xs text-muted-foreground">
                L&apos;image sera envoyée au modèle d&apos;IA (Claude, d&apos;Anthropic), sans ses métadonnées. SysMaster ne la
                conserve pas, et Anthropic ne s&apos;en sert pas pour entraîner ses modèles. Ce qui est visible à l&apos;écran (noms, adresses) ne
                peut pas être masqué avant l&apos;envoi : recadrez sur le message d&apos;erreur. Compte dans votre quota
                quotidien.
              </p>
              <Button type="button" variant="outline" size="sm" className="mt-2" disabled={busy} aria-describedby={aiHelpId} onClick={() => void askAi()}>
                {state.kind === 'sending' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
                Faire lire la capture par l&apos;IA
              </Button>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">Connectez-vous pour faire lire la capture par l&apos;IA.</p>
          )}
        </div>
      )}

      <div role="status" aria-live="polite" className="mt-1 text-xs">
        {state.kind === 'reading' && `Lecture de la capture… ${state.percent} %`}
        {state.kind === 'sending' && 'Lecture par l’IA en cours…'}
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
