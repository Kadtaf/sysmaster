import { describeMasked } from '@sysmaster/contracts';
import { useState } from 'react';
import { View } from 'react-native';
import type { ApiClient } from '../lib/api';
import { failureMessage } from '../lib/assistant';
import { evidenceFrom, pickScreenshot, prepareForVision, readWithAi, type PickedImage } from '../lib/screenshot';
import { useTheme } from '../lib/theme';
import { Body, Button } from './ui';

/**
 * Capture d'écran dans le diagnostic mobile. Le téléphone n'a pas de lecture locale (pas de module
 * de reconnaissance de texte dans Expo) : la capture n'est lue que par l'IA, à la demande explicite
 * de la personne connectée, après l'avertissement. Rien n'est envoyé au simple choix de l'image.
 */
export function ScreenshotAi({ api, signedIn, platform, onText }: { api: ApiClient; signedIn: boolean; platform: string; onText: (text: string) => void }) {
  const t = useTheme();
  const [image, setImage] = useState<PickedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!signedIn) {
    return <Body muted style={{ fontSize: 14 }}>Connectez-vous pour faire lire une capture d’écran par l’IA.</Body>;
  }

  const choose = async () => {
    setError(null);
    setStatus(null);
    try {
      const picked = await pickScreenshot();
      if (picked) setImage(picked);
    } catch {
      setError('Impossible d’ouvrir vos photos. Vérifiez l’autorisation dans les réglages du téléphone.');
    }
  };

  const send = async () => {
    if (!image) return;
    setBusy(true);
    setError(null);
    try {
      const reading = await readWithAi(api, await prepareForVision(image), platform);
      if (!reading.isScreenshot) {
        setError('Selon l’IA, cette image n’est pas une capture d’écran : rien n’a été ajouté.');
        return;
      }
      onText(evidenceFrom(reading));
      setImage(null); // une seule lecture par l'IA pour une même image
      const masked = describeMasked(reading.masked);
      setStatus(
        `Lecture de l’IA ajoutée à l’extrait de journal : relisez-la avant d’analyser.${masked ? ` Masqué : ${masked}.` : ''} Il vous reste ${reading.remainingToday} demande(s) à l’IA aujourd’hui.`,
      );
    } catch (e) {
      setError(failureMessage(e, 'diagnostic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, padding: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: t.border, borderRadius: 8 }}>
      <Body>Capture d’écran du message d’erreur</Body>
      <Body muted style={{ fontSize: 14 }}>
        L’IA recopie le texte de la capture et décrit ce qu’elle montre (écran bleu, icône d’erreur). L’image est envoyée au modèle
        d’IA (Claude, d’Anthropic), réduite et sans ses métadonnées ; SysMaster ne la conserve pas. Ce qui est visible à l’écran
        (un nom, une adresse) ne peut pas être masqué : recadrez sur le message d’erreur. Compte dans votre quota quotidien.
      </Body>
      <Button title={image ? 'Choisir une autre capture' : 'Choisir une capture'} variant="secondary" onPress={() => void choose()} disabled={busy} />
      {image && <Button title="Faire lire la capture par l’IA" onPress={() => void send()} busy={busy} />}
      {status && <Body accessibilityLiveRegion="polite">{status}</Body>}
      {error && <Body accessibilityRole="alert">{error}</Body>}
    </View>
  );
}
