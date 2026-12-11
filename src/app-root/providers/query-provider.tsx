import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type PropsWithChildren } from 'react';

import { ApiError } from '@shared/api';
import { keepQueryCacheOffline } from '@shared/lib/offline-cache';
import { bindOnlineManager, isPhoneOffline } from '@shared/lib/network-status';

export function QueryProvider({ children }: PropsWithChildren) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Every screen asks the server again when it opens. Data is kept in memory for a week so it can be copied to the encrypted
            // store on the phone (see offline-cache.ts). The cache is cleared on sign-out, account deletion and profile switch.
            staleTime: 0,
            gcTime: 7 * 24 * 60 * 60 * 1000,
            // A screen that opens always asks the server for its data again, even when the same data was loaded a moment ago.
            refetchOnMount: 'always',
            // Do not retry client errors (4xx); retry transient failures once.
            retry: (count, error) => !isPhoneOffline() && !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
          },
        },
      }),
  );

  // While offline, queries stop asking the server and show the data already kept on the phone.
  useEffect(() => {
    bindOnlineManager();
    // When the connection comes back, every screen loads its data again. Screens that are open update now; the rest on their next open.
    const unsubscribe = onlineManager.subscribe((online) => {
      // Every query is asked again, including the ones no screen shows, so an old error does not stay on screen.
      if (online) void client.invalidateQueries({ refetchType: 'all' });
    });
    const stopKeeping = keepQueryCacheOffline(client);
    return () => {
      unsubscribe();
      stopKeeping();
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
