import * as Notifications from 'expo-notifications';
import { Stack, useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { appRouteFor } from '../lib/api';
import { AuthProvider } from '../lib/auth/auth-context';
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
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Accueil' }} />
      <Stack.Screen name="parcours/[slug]" options={{ title: 'Parcours' }} />
      <Stack.Screen name="cours/[slug]/index" options={{ title: 'Cours' }} />
      <Stack.Screen name="cours/[slug]/[lecon]" options={{ title: 'Leçon' }} />
      <Stack.Screen name="commandes/[slug]" options={{ title: 'Fiche commande' }} />
      <Stack.Screen name="assistant" options={{ title: 'Assistant' }} />
      <Stack.Screen name="diagnostic" options={{ title: 'Diagnostic' }} />
      <Stack.Screen name="positionnement" options={{ title: 'Test de positionnement' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="auto" />
        <Navigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
