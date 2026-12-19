import { Platform } from 'react-native';

import { api, getAccessToken } from '@shared/api';

// The picture sources of the exercise library, loaded once per picture and kept for the whole session. On web the picture is
// downloaded once (with the sign-in) and kept as a local blob, because the browser cannot cache a request that carries a sign-in.
// On the phone the picture is requested once with its sign-in, and the image cache keeps it on disk.
export interface PictureSource {
  uri: string;
  headers?: Record<string, string>;
}

const resolved = new Map<string, PictureSource>();
const loading = new Map<string, Promise<PictureSource | null>>();

function pictureKey(exerciseId: string, slot: string): string {
  return `${exerciseId}/${slot}`;
}

// The source already loaded for a picture, if any. Used on first render so a picture never flashes back to empty.
export function loadedPicture(exerciseId: string, slot: string): PictureSource | null {
  return resolved.get(pictureKey(exerciseId, slot)) ?? null;
}

// Loads a picture once. Later calls get the same source object, so the image is not requested again.
export function loadPicture(exerciseId: string, slot: string): Promise<PictureSource | null> {
  const key = pictureKey(exerciseId, slot);
  const known = resolved.get(key);
  if (known) return Promise.resolve(known);
  const pending = loading.get(key);
  if (pending) return pending;

  const url = `${api.defaults.baseURL}/v1/exercises/${exerciseId}/images/${encodeURIComponent(slot)}`;
  const token = getAccessToken();
  const request = (async (): Promise<PictureSource | null> => {
    if (Platform.OS === 'web') {
      const globals = globalThis as unknown as {
        fetch: (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; blob: () => Promise<unknown> }>;
        URL: { createObjectURL: (blob: unknown) => string };
      };
      const response = await globals.fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!response.ok) return null;
      const source: PictureSource = { uri: globals.URL.createObjectURL(await response.blob()) };
      resolved.set(key, source);
      return source;
    }
    const source: PictureSource = { uri: url, headers: token ? { Authorization: `Bearer ${token}` } : {} };
    resolved.set(key, source);
    return source;
  })().finally(() => {
    loading.delete(key);
  });

  loading.set(key, request);
  return request;
}
