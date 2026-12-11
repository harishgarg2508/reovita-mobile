import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { registerPushDevice, removePushDevice } from '@entities/notification';

// Push notifications to this phone. The server sends only a generic message with a notification id and an inbox link
// (see reovita-service push.service.ts). The text itself is read from the signed-in inbox when the user opens the app.
//
// Push needs a real device and a development or store build. Expo Go on Android does not support it.

let currentToken: string | null = null;
let handlerSet = false;

function ensureHandler(): void {
  if (handlerSet) return;
  handlerSet = true;
  // Show the banner while the app is open too. The inbox updates from the live stream either way.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// Asks for permission, gets this phone's Expo push token and registers it with the server.
// Silent when permission is refused or the device cannot receive push: the inbox still works.
export async function registerForPush(): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  ensureHandler();
  try {
    const current = await Notifications.getPermissionsAsync();
    const status = current.status === 'granted' ? current.status : (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Health updates',
        // AndroidImportance.HIGH (6): the enum is not re-exported by this SDK's index, so the value is written out.
        importance: 6,
      });
    }

    const { data: token } = await Notifications.getExpoPushTokenAsync();
    await registerPushDevice(token, Platform.OS === 'ios' ? 'ios' : 'android');
    currentToken = token;
  } catch {
    // Push is optional. A failure here must not block the app.
  }
}

// Removes this phone from the server's push list. Call before sign-out, while the access token is still valid.
export async function unregisterPushDevice(): Promise<void> {
  const token = currentToken;
  currentToken = null;
  if (!token) return;
  try {
    await removePushDevice(token);
  } catch {
    // Ignored: the server stops sending to a token it can no longer reach, and the sign-out goes on.
  }
}

// Shows the number of unread notifications on the app icon. Zero clears it.
export async function setBadgeCount(count: number): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, count));
  } catch {
    // Some launchers do not show badges. Nothing to do.
  }
}

// The screen to open when the user taps a notification, or null.
export function deepLinkFromResponse(response: Notifications.NotificationResponse | null): string | null {
  const link = response?.notification.request.content.data?.deepLink;
  return typeof link === 'string' && link.startsWith('/') ? link : null;
}
