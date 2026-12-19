import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useGlobalSearchParams, useRouter, type Href } from 'expo-router';

import { goBackOr } from './screen-back-button';
import { setActiveReturnPath } from './return-path';

// Short names for the screens a back button can return to. ?return=settings opens the profile tab.
const RETURN_ALIASES: Record<string, string> = { settings: '/(app)/(tabs)/settings' };
// Mounted once in the root layout. Follows the current URL's ?return= value, so a back button goes there first.
// Only in-app paths are accepted (they start with "/").
// The Android hardware back uses the same return path. Screen-level handlers run first; one that returns false falls through to this one.
export function ReturnPathSync() {
  const params = useGlobalSearchParams<{ return?: string | string[] }>();
  const router = useRouter();
  const raw = Array.isArray(params.return) ? params.return[0] : params.return;
  const path = raw && RETURN_ALIASES[raw] ? RETURN_ALIASES[raw] : raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : null;
  // The return path of the screen on top right now. The hardware back reads this, not the shared value, so a path left over from an earlier
  // screen cannot send the person back to a screen they are already on (that loop reopened the subscription and profile screens).
  const pathRef = useRef<string | null>(path);
  useEffect(() => {
    pathRef.current = path;
    setActiveReturnPath(path);
  }, [path]);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const target = pathRef.current;
      if (!target) return false;
      goBackOr(router, target as Href);
      return true;
    });
    return () => sub.remove();
  }, [router]);
  return null;
}
