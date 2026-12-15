import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { MODEL_CATALOG, type ModelSpec } from './model-catalog';

// Download state for each model, kept outside React so a download keeps running when the sheet closes.
// A download is stored as `<file>.part` and grows chunk by chunk, so a stop (pause, lost network, app closed) keeps what
// was already fetched and the next start continues from the last byte written.
export type ModelStatus =
  | { kind: 'missing' }
  | { kind: 'downloading'; bytes: number; total: number | null }
  | { kind: 'paused'; bytes: number; total: number | null; message?: string }
  | { kind: 'installed'; bytes: number }
  | { kind: 'unavailable' };

const CHUNK_BYTES = 8 * 1024 * 1024;

// Models are stored on the phone. The web build has no file system, so every model shows as unavailable there.
const onPhone = Platform.OS !== 'web';

const statuses = new Map<string, ModelStatus>();
const totals = new Map<string, number>();
// The run control for each model that is downloading right now. 'pause' and 'cancel' are read between chunks.
const running = new Map<string, 'run' | 'pause' | 'cancel'>();
const listeners = new Set<() => void>();
let version = 0;

function emit(id: string, status: ModelStatus) {
  statuses.set(id, status);
  version += 1;
  listeners.forEach((listen) => listen());
}

function modelsDir() {
  return new Directory(Paths.document, 'models');
}

function finalFile(spec: ModelSpec) {
  return new File(modelsDir(), spec.fileName);
}

function partFile(spec: ModelSpec) {
  return new File(modelsDir(), `${spec.fileName}.part`);
}

function partBytes(spec: ModelSpec) {
  const part = partFile(spec);
  return part.exists ? part.size : 0;
}

function ensureDir() {
  const dir = modelsDir();
  if (!dir.exists) dir.create();
}

// Asks the server for the full size with a one-byte range request, so the progress bar knows the total.
async function probeTotal(url: string): Promise<number> {
  const res = await fetch(url, { headers: { Range: 'bytes=0-0' } });
  if (res.status !== 206) throw new Error(`Server answered ${res.status}`);
  const total = Number(res.headers.get('content-range')?.split('/')[1]);
  if (!Number.isFinite(total) || total <= 0) throw new Error('Size unknown');
  return total;
}

// Reads the file system once for every model so the sheet shows what is installed, what is partly downloaded, and what is missing.
export async function refreshModelStatuses() {
  if (!onPhone) {
    for (const spec of MODEL_CATALOG) emit(spec.id, { kind: 'unavailable' });
    return;
  }
  for (const spec of MODEL_CATALOG) {
    if (running.has(spec.id)) continue;
    const final = finalFile(spec);
    if (final.exists) {
      emit(spec.id, { kind: 'installed', bytes: final.size });
    } else if (partFile(spec).exists) {
      emit(spec.id, { kind: 'paused', bytes: partBytes(spec), total: totals.get(spec.id) ?? null });
    } else {
      emit(spec.id, spec.sourceUrl ? { kind: 'missing' } : { kind: 'unavailable' });
    }
  }
}

// Starts a download, or resumes one that was paused or stopped. Fetches the file in ranged chunks and writes each one at its offset.
export async function startModelDownload(spec: ModelSpec) {
  if (!onPhone || !spec.sourceUrl || running.has(spec.id)) return;
  running.set(spec.id, 'run');
  try {
    ensureDir();
    const part = partFile(spec);
    if (!part.exists) part.create();

    const total = await probeTotal(spec.sourceUrl);
    totals.set(spec.id, total);
    // A partial file larger than the server's copy cannot be a prefix of it, so it is started again.
    if (part.size > total) {
      part.delete();
      part.create();
    }
    let bytes = part.size;
    emit(spec.id, { kind: 'downloading', bytes, total });

    const handle = part.open(FileMode.ReadWrite);
    try {
      handle.offset = bytes;
      while (bytes < total && running.get(spec.id) === 'run') {
        const end = Math.min(bytes + CHUNK_BYTES, total) - 1;
        const res = await fetch(spec.sourceUrl, { headers: { Range: `bytes=${bytes}-${end}` } });
        if (res.status !== 206) throw new Error(`Server answered ${res.status}`);
        const chunk = new Uint8Array(await res.arrayBuffer());
        if (chunk.length === 0) throw new Error('Empty chunk');
        await handle.writeBytes(chunk);
        bytes += chunk.length;
        emit(spec.id, { kind: 'downloading', bytes, total });
      }
    } finally {
      handle.close();
    }

    const control = running.get(spec.id);
    if (control === 'cancel') {
      if (part.exists) part.delete();
      emit(spec.id, { kind: 'missing' });
    } else if (bytes < total) {
      emit(spec.id, { kind: 'paused', bytes, total });
    } else {
      const final = finalFile(spec);
      if (final.exists) final.delete();
      await part.move(final);
      emit(spec.id, { kind: 'installed', bytes: final.size });
    }
  } catch {
    // Keep the partial file, so Resume continues from where it stopped.
    const bytes = partBytes(spec);
    if (running.get(spec.id) === 'cancel') {
      const part = partFile(spec);
      if (part.exists) part.delete();
      emit(spec.id, { kind: 'missing' });
    } else {
      emit(spec.id, {
        kind: 'paused',
        bytes,
        total: totals.get(spec.id) ?? null,
        message: 'The download stopped. Tap Resume to continue.',
      });
    }
  } finally {
    running.delete(spec.id);
  }
}

// Stops after the chunk in progress. The partial file stays, so Resume can pick it up.
export function pauseModelDownload(spec: ModelSpec) {
  if (running.get(spec.id) === 'run') running.set(spec.id, 'pause');
}

// Stops the download and deletes the partial file.
export async function cancelModelDownload(spec: ModelSpec) {
  if (running.has(spec.id)) {
    running.set(spec.id, 'cancel');
    return;
  }
  const part = partFile(spec);
  if (part.exists) part.delete();
  emit(spec.id, spec.sourceUrl ? { kind: 'missing' } : { kind: 'unavailable' });
}

export async function removeModel(spec: ModelSpec) {
  if (!onPhone) return;
  const final = finalFile(spec);
  if (final.exists) final.delete();
  emit(spec.id, spec.sourceUrl ? { kind: 'missing' } : { kind: 'unavailable' });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useModelStatuses(): Record<string, ModelStatus> {
  useSyncExternalStore(subscribe, () => version, () => version);
  const result: Record<string, ModelStatus> = {};
  for (const spec of MODEL_CATALOG) {
    result[spec.id] = statuses.get(spec.id) ?? { kind: spec.sourceUrl ? 'missing' : 'unavailable' };
  }
  return result;
}
