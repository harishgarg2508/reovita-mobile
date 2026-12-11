import { persistQueryClient, type PersistedClient, type Persister } from '@tanstack/react-query-persist-client';
import type { QueryClient } from '@tanstack/react-query';

import { clearOfflineStore, kvDelete, kvGet, kvSet } from './offline-store';

// The React Query cache is copied to the encrypted store, so the last data seen stays on screen when the phone is offline.
// One cache is kept at a time: it belongs to the profile in use, and it is cleared on sign-out, account deletion and profile switch.
const CACHE_KEY = 'react-query-cache';
const CACHE_VERSION = 1;
// Cached data older than this is dropped on restore.
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// The account identity (real name, email) is never cached, so it is never stored next to health data.
const NEVER_CACHED_ROOTS = new Set<unknown>(['account']);

const persister: Persister = {
  persistClient: async (client: PersistedClient) => {
    try {
      await kvSet(CACHE_KEY, JSON.stringify(client));
    } catch {
      // A failed write only means the next offline start has less data.
    }
  },
  restoreClient: async () => {
    try {
      const raw = await kvGet(CACHE_KEY);
      return raw ? (JSON.parse(raw) as PersistedClient) : undefined;
    } catch {
      return undefined;
    }
  },
  removeClient: async () => {
    await kvDelete(CACHE_KEY).catch(() => undefined);
  },
};

// Starts keeping the query cache on this phone. Returns a function that stops it.
export function keepQueryCacheOffline(queryClient: QueryClient): () => void {
  const [unsubscribe] = persistQueryClient({
    queryClient,
    persister,
    maxAge: MAX_AGE_MS,
    buster: String(CACHE_VERSION),
    dehydrateOptions: {
      shouldDehydrateQuery: (query) => query.state.status === 'success' && !NEVER_CACHED_ROOTS.has(query.queryKey[0]),
      shouldDehydrateMutation: () => false,
    },
  });
  return unsubscribe;
}

// Removes the cached data from the phone. Call on sign-out, account deletion and profile switch.
export async function clearOfflineCache(): Promise<void> {
  await clearOfflineStore();
}
