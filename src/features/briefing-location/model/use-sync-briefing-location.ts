import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';

import { useConsentGrants } from '@entities/consent';

import { saveBriefingLocation } from './briefing-location.api';

// The daily briefing uses the phone's position. The position is sent only when the subject has
// granted the `location` consent and the OS location permission is granted. The OS permission is
// asked for at launch (request-app-permissions); this hook never prompts.
const RESYNC_AFTER_MS = 6 * 60 * 60 * 1000;
let lastSyncedAt = 0;

async function syncOnce(): Promise<void> {
  if (Date.now() - lastSyncedAt < RESYNC_AFTER_MS) return;
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== Location.PermissionStatus.GRANTED) return;

  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await saveBriefingLocation(position.coords.latitude, position.coords.longitude, tz);
  lastSyncedAt = Date.now();
}

// Mounts once per dashboard view. Sends the position when the consent is on, and again when the app
// comes back to the foreground after RESYNC_AFTER_MS. Failures are ignored: the briefing then keeps
// its last saved location.
export function useSyncBriefingLocation(): void {
  const consents = useConsentGrants();
  const locationGranted = consents.granted.has('location');

  useEffect(() => {
    if (Platform.OS === 'web' || !locationGranted) return;

    const run = () => {
      syncOnce().catch(() => {
        // Location services off, permission denied, or the plan does not include the briefing.
      });
    };

    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, [locationGranted]);
}
