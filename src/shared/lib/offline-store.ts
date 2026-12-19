import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

// Encrypted local store for the data shown when the phone is offline. The database is encrypted with SQLCipher
// (see the expo-sqlite plugin in app.json). Its 32-byte key is random, created once, and kept in the device keystore
// (SecureStore) so it never sits next to the data. The key is available only after the first unlock and never leaves the device.
const DB_NAME = 'offline.db';
const KEY_NAME = 'vita.offline.db-key';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function loadOrCreateKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing) return existing;
  const bytes = await Crypto.getRandomBytesAsync(32);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, hex, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  return hex;
}

function open(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const hex = await loadOrCreateKey();
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      // The key must be set before anything else touches the database.
      await db.execAsync(`PRAGMA key = "x'${hex}'";`);
      await db.execAsync('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);');
      return db;
    })();
    // A failed open is retried on the next call instead of being cached.
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

export async function kvGet(key: string): Promise<string | null> {
  const db = await open();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  const db = await open();
  await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, value]);
}

export async function kvDelete(key: string): Promise<void> {
  const db = await open();
  await db.runAsync('DELETE FROM kv WHERE key = ?', [key]);
}

// Removes every stored value. secure_delete overwrites the freed pages, so old values are not left in the file.
export async function clearOfflineStore(): Promise<void> {
  try {
    const db = await open();
    await db.execAsync('PRAGMA secure_delete = ON;');
    await db.runAsync('DELETE FROM kv');
  } catch {
    // Nothing stored yet, or the store cannot be opened: nothing to clear.
  }
}
