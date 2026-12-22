import * as Notifications from 'expo-notifications';
import { Stack, useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { appRouteFor } from '../lib/api';
import { I18nProvider, useI18n } from '../i18n';
import { AuthProvider } from '../lib/auth/auth-context';
import { secureStore } from '../lib/auth/secure-store';
import { config } from '../lib/config';
import { hrefOf, showNotificationsInForeground } from '../lib/push-native';
import { useTheme } from '../lib/theme';

showNotificationsInForeground();

/** Toucher une notification ouvre ce dont elle parle : l'écran de l'application s'il existe, sinon le site. */
function useOpenTappedNotifications() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const href = hrefOf(response ?? null);
    if (!href) return;
    const route = appRouteFor(href);
    if (route) router.navigate(route as Href);
    else void WebBrowser.openBrowserAsync(`${config.webUrl}${href}`);
    void Notifications.clearLastNotificationResponseAsync();
  }, [response, router]);
}

function Navigator() {
  const t = useTheme();
  const { t: m } = useI18n();
  useOpenTappedNotifications();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.background },
        headerTintColor: t.primary,
        headerTitleStyle: { color: t.text },
        contentStyle: { backgroundColor: t.background },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: m.nav.home }} />
      <Stack.Screen name="parcours/[slug]" options={{ title: m.nav.path }} />
      <Stack.Screen name="cours/[slug]/index" options={{ title: m.nav.course }} />
      <Stack.Screen name="cours/[slug]/[lecon]" options={{ title: m.nav.lesson }} />
      <Stack.Screen name="commandes/[slug]" options={{ title: m.nav.command }} />
      <Stack.Screen name="assistant" options={{ title: m.nav.assistant }} />
      <Stack.Screen name="diagnostic" options={{ title: m.nav.diagnostic }} />
      <Stack.Screen name="positionnement" options={{ title: m.nav.placement }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider store={secureStore}>
        <AuthProvider>
          <StatusBar style="auto" />
          <Navigator />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
