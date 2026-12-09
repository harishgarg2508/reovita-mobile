import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { useAppSelector } from '@app-root/store';
import { useUnreadCount } from '@entities/notification';
import { selectIsSignedIn } from '@entities/session';

import { deepLinkFromResponse, registerForPush, setBadgeCount } from '../bootstrap/register-notifications';

// Mounted inside the session provider. Does nothing while signed out.
export function PushProvider() {
  const signedIn = useAppSelector(selectIsSignedIn);
  if (!signedIn) return null;
  return <PushSync />;
}

// Registers the phone once the user is signed in, keeps the app-icon badge equal to the unread count,
// and opens the inbox when a notification is tapped (including the tap that launched the app).
function PushSync() {
  const unread = useUnreadCount();

  useEffect(() => {
    void registerForPush();
  }, []);

  useEffect(() => {
    if (unread.data !== undefined) void setBadgeCount(unread.data);
  }, [unread.data]);

  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      const href = deepLinkFromResponse(response);
      if (href) router.push(href as never);
    };
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);

  return null;
}
