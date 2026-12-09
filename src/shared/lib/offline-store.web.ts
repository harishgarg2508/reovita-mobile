// Web has no encrypted SQLite (expo-sqlite's web build cannot bundle its wasm here), so nothing is kept offline in the
// browser. The native build uses offline-store.ts. These functions keep the same shape so callers need no platform checks.

export async function kvGet(_key: string): Promise<string | null> {
  return null;
}

export async function kvSet(_key: string, _value: string): Promise<void> {}

export async function kvDelete(_key: string): Promise<void> {}

export async function clearOfflineStore(): Promise<void> {}
