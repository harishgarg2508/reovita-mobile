import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

// The phone is offline when it has no connection, or it has one that does not reach the internet.
export function isOfflineState(state: NetInfoState): boolean {
  return state.isConnected === false || state.isInternetReachable === false;
}

let bound = false;
// The latest reading, read by the API client before each request so an offline phone makes no call.
let offlineNow = false;

// True while the phone is offline, as of the last reading. Requests are not sent while this is true.
export function isPhoneOffline(): boolean {
  return offlineNow;
}

// Tells React Query when the phone is online. Queries pause while offline and resume when the connection returns.
export function bindOnlineManager(): void {
  if (bound) return;
  bound = true;
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      offlineNow = isOfflineState(state);
      setOnline(!offlineNow);
    }),
  );
}

// True while the phone is offline. Updates as the connection changes.
export function useIsOffline(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => NetInfo.addEventListener((state) => setOffline(isOfflineState(state))), []);
  return offline;
}
