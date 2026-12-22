import { describeMasked } from '@sysmaster/contracts';
import { useState } from 'react';
import { View } from 'react-native';
import type { ApiClient } from '../lib/api';
import { useI18n } from '../i18n';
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
  const { t: m, locale } = useI18n();

  if (!signedIn) {
    return <Body muted style={{ fontSize: 14 }}>{m.screenshot.signIn}</Body>;
  }

  const choose = async () => {
    setError(null);
    setStatus(null);
    try {
      const picked = await pickScreenshot();
      if (picked) setImage(picked);
    } catch {
      setError(m.screenshot.pickFailed);
    }
  };

  const send = async () => {
    if (!image) return;
    setBusy(true);
    setError(null);
    try {
      const reading = await readWithAi(api, await prepareForVision(image), platform);
      if (!reading.isScreenshot) {
        setError(m.screenshot.notScreenshot);
        return;
      }
      onText(evidenceFrom(reading, m.screenshot.header));
      setImage(null); // une seule lecture par l'IA pour une même image
      setStatus(m.screenshot.added(describeMasked(reading.masked, locale), reading.remainingToday));
    } catch (e) {
      setError(failureMessage(e, 'diagnostic', m.errors));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, padding: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: t.border, borderRadius: 8 }}>
      <Body>{m.screenshot.title}</Body>
      <Body muted style={{ fontSize: 14 }}>{m.screenshot.text}</Body>
      <Button title={image ? m.screenshot.pickOther : m.screenshot.pick} variant="secondary" onPress={() => void choose()} disabled={busy} />
      {image && <Button title={m.screenshot.send} onPress={() => void send()} busy={busy} />}
      {status && <Body accessibilityLiveRegion="polite">{status}</Body>}
      {error && <Body accessibilityRole="alert">{error}</Body>}
    </View>
  );
}
