import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

// Web uses the browser's own online and offline events. NetInfo's reachability probe is not used on web: it throws
// an uncaught AbortError there. The native build uses network-status.ts.

let bound = false;

// Tells React Query when the browser is online. Queries pause while offline and resume when the connection returns.
export function bindOnlineManager(): void {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  onlineManager.setEventListener((setOnline) => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  });
}

// True while the browser reports no connection. Updates as the connection changes.
export function useIsOffline(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return offline;
}
