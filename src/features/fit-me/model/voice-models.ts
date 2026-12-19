import { Platform } from 'react-native';

import { getSelectedVoice } from './voice-catalog';

// The native file and model modules are loaded only when a size is read. Importing them at the top would crash the web app,
// which has no native modules.

// The read-aloud voice models the app can use. Each platform uses one of them: Android ships the voice inside the app,
// iOS downloads the same voice once, and web downloads the browser build of the same voice.
async function folderBytes(path: string): Promise<number> {
  const { readDir } = await import('@dr.pogodin/react-native-fs');
  let total = 0;
  for (const entry of await readDir(path)) {
    total += entry.isDirectory() ? await folderBytes(entry.path) : Number(entry.size);
  }
  return total;
}

// How much storage the voice uses on this device: 0 until the person downloads it.
export async function voiceStorageBytes(): Promise<number> {
  // The voice runs on Android only; the browser holds nothing for it.
  if (Platform.OS === 'web') return 0;
  const { getModelPath, ModelCategory } = await import('react-native-sherpa-onnx/download');
  const localPath = await getModelPath(ModelCategory.Tts, getSelectedVoice().modelId);
  if (!localPath) return 0;
  return folderBytes(localPath);
}

// A size for display, such as "92.4 MB".
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
