import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { PushSettings } from '../../components/push-settings';
import { Body, Button, Card, Choice, Screen, Title } from '../../components/ui';
import { LOCALE_NAMES, LOCALES, useI18n } from '../../i18n';
import { useAuth } from '../../lib/auth/auth-context';
import { config } from '../../lib/config';

export default function Account() {
  const { status, profile, signIn, signOut, error, cache } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const [cleared, setCleared] = useState(false);
  const openWeb = (path: string) => void WebBrowser.openBrowserAsync(`${config.webUrl}${path}`);

  return (
    <Screen>
      <Title>{t.account.title}</Title>
      {status === 'signedIn' ? (
        <Card>
          <Body style={{ fontWeight: '700' }}>{profile?.displayName ?? t.account.signedIn}</Body>
          {profile && <Body muted>{profile.email}</Body>}
          <Button title={t.common.signOut} variant="secondary" onPress={() => void signOut()} />
        </Card>
      ) : (
        <Card>
          <Body>{t.account.signInText}</Body>
          <Button title={t.common.signIn} onPress={() => void signIn()} />
          {error && <Body accessibilityRole="alert">{error}</Body>}
        </Card>
      )}

      <Choice label={t.account.language} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))} value={locale} onChange={setLocale} />
      <Body muted>{t.account.languageHint}</Body>

      {status === 'signedIn' && <PushSettings />}

      <Title level={2}>{t.account.offline}</Title>
      <Body muted>{t.account.offlineText}</Body>
      <Button
        title={cleared ? t.account.cleared : t.account.clear}
        variant="secondary"
        onPress={() => void cache.clear().then(() => setCleared(true))}
      />

      <Title level={2}>{t.account.data}</Title>
      <Body muted>{t.account.dataText}</Body>
      <Button title={t.account.privacy} variant="secondary" onPress={() => openWeb('/compte')} />
      <Button title={t.account.policy} variant="secondary" onPress={() => openWeb('/confidentialite')} />
    </Screen>
  );
}
