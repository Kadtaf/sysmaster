import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { NotificationsPort } from './push';

type Extra = { eas?: { projectId?: string } };

/** Notifications du système, par expo-notifications. */
export const nativeNotifications: NotificationsPort = {
  projectId: (Constants.expoConfig?.extra as Extra | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId ?? null,
  platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'other',
  permission: async () => (await Notifications.getPermissionsAsync()).status as 'granted' | 'denied' | 'undetermined',
  requestPermission: async () => {
    if (Platform.OS === 'android') {
      // Android 8 et plus : un canal est nécessaire avant la première notification.
      await Notifications.setNotificationChannelAsync('default', { name: 'SysMaster', importance: Notifications.AndroidImportance.DEFAULT });
    }
    return (await Notifications.requestPermissionsAsync()).status as 'granted' | 'denied' | 'undetermined';
  },
  expoPushToken: async (projectId) => (await Notifications.getExpoPushTokenAsync({ projectId })).data,
};

/** Une notification reçue pendant que l'application est ouverte s'affiche aussi en bannière. */
export function showNotificationsInForeground() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Lien porté par une notification touchée (chemin interne seulement). */
export function hrefOf(response: Notifications.NotificationResponse | null): string | null {
  const href = response?.notification.request.content.data?.href;
  return typeof href === 'string' && /^\/(?!\/)[^\s\\]*$/.test(href) ? href : null;
}
