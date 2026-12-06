import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import type { TtsEngine } from 'react-native-sherpa-onnx/tts';

import { getSelectedVoice, loadSavedVoice, saveVoice } from './voice-catalog';

// The voice is the one the person chose (see voice-catalog.ts). Nothing about the person or their health is sent; only the step text is spoken on the device.

// The sherpa-onnx native module is loaded only when a step is first read. Importing it at the top of the screen would
// fail on web and on a build without the native module.
export const VOICE_UNAVAILABLE = 'Reading aloud needs the installed Android app. It is not available on web or in Expo Go.';

async function loadSherpa() {
  if (Platform.OS === 'web') throw new Error(VOICE_UNAVAILABLE);
  try {
    const [root, tts, download] = await Promise.all([
      import('react-native-sherpa-onnx'),
      import('react-native-sherpa-onnx/tts'),
      import('react-native-sherpa-onnx/download'),
    ]);
    return { root, tts, download };
  } catch {
    throw new Error(VOICE_UNAVAILABLE);
  }
}

// The reading speed the person picked: 0.75x to 1.5x, 1x is normal. It applies to each step as it is made.
export const READ_SPEEDS = [0.75, 1, 1.25, 1.5] as const;
const SPEED_KEY = 'fit-me.read-aloud-speed';
let readSpeed = 1;

export function getReadSpeed(): number {
  return readSpeed;
}

export async function loadReadSpeed(): Promise<number> {
  try {
    const raw = Number(await AsyncStorage.getItem(SPEED_KEY));
    if ((READ_SPEEDS as readonly number[]).includes(raw)) readSpeed = raw;
  } catch {
    // Storage unavailable: normal speed is used.
  }
  return readSpeed;
}

export async function saveReadSpeed(speed: number): Promise<void> {
  if (!(READ_SPEEDS as readonly number[]).includes(speed)) return;
  readSpeed = speed;
  await AsyncStorage.setItem(SPEED_KEY, String(speed)).catch(() => undefined);
}

// The pause before each step is spoken, in milliseconds.
const STEP_PAUSE_MS = 1500;

export interface ReadAloudHandlers {
  // A step started being spoken (its index in the list).
  onStep: (index: number) => void;
  // Reading finished, or was stopped.
  onDone: () => void;
  onError: (message: string) => void;
}

// The voice download state, shared by the mic sheet and the reader. The download keeps running when the sheet is closed.
export type VoiceStatus = 'idle' | 'downloading' | 'paused' | 'ready' | 'error';
export interface VoiceState {
  status: VoiceStatus;
  // Download progress, 0 to 100.
  percent: number;
  error: string | null;
}

let voiceState: VoiceState = { status: 'idle', percent: 0, error: null };
const voiceListeners = new Set<() => void>();

function setVoice(patch: Partial<VoiceState>) {
  voiceState = { ...voiceState, ...patch };
  voiceListeners.forEach((listener) => listener());
}

export function getVoiceState(): VoiceState {
  return voiceState;
}

export function subscribeVoice(listener: () => void): () => void {
  voiceListeners.add(listener);
  return () => {
    voiceListeners.delete(listener);
  };
}

const reportProgress = (percent: number | null) => {
  if (percent !== null) setVoice({ percent });
};

let voiceDownload: Promise<void> | null = null;

// Downloads the voice (or loads it when it is already on the phone). Resolves once it is ready; rejects with the reason otherwise.
export function startVoiceDownload(): Promise<void> {
  if (voiceState.status === 'ready') return Promise.resolve();
  if (!voiceDownload) {
    setVoice({ status: 'downloading', percent: 0, error: null });
    voiceDownload = getEngine(reportProgress).then(
      () => {
        setVoice({ status: 'ready', percent: 100 });
      },
      (error: unknown) => {
        voiceDownload = null;
        if (isPauseError(error)) {
          // Paused on purpose: the saved parts stay, and resuming continues from them.
          setVoice({ status: 'paused', error: null });
        } else {
          setVoice({ status: 'error', error: error instanceof Error ? error.message : 'The voice could not be downloaded.' });
        }
        throw error;
      },
    );
  }
  return voiceDownload;
}

// Pauses the voice download. What is already downloaded is kept; resuming continues from it.
export async function pauseVoiceDownload(): Promise<void> {
  if (voiceState.status !== 'downloading') return;
  const { download } = await loadSherpa();
  await download.pauseDownload(download.ModelCategory.Tts, getSelectedVoice().modelId);
}

// Sets the status from what is already on the phone, so a voice downloaded in an earlier visit shows as ready.
// Does nothing while a download is running.
export async function checkVoiceInstalled(): Promise<void> {
  if (voiceState.status === 'downloading') return;
  await loadSavedVoice();
  await loadReadSpeed();
  try {
    const { download } = await loadSherpa();
    const installed = await download.isModelDownloaded(download.ModelCategory.Tts, getSelectedVoice().modelId);
    setVoice({ status: installed ? 'ready' : 'idle', percent: installed ? 100 : 0, error: null });
  } catch {
    setVoice({ status: 'idle', percent: 0, error: null });
  }
}

// Selects a voice the person chose and checks whether it is already on the phone. A voice not yet downloaded shows Download.
export async function chooseVoice(id: string): Promise<void> {
  const voice = await saveVoice(id);
  if (!voice) return;
  enginePromise = null;
  engineModelId = null;
  voiceDownload = null;
  setVoice({ status: 'idle', percent: 0, error: null });
  await checkVoiceInstalled();
}

// Removes the downloaded voice and downloads it again.
export function redownloadVoice(): Promise<void> {
  if (voiceState.status === 'downloading') return Promise.resolve();
  enginePromise = null;
  engineModelId = null;
  voiceDownload = null;
  overwriteNext = true;
  setVoice({ status: 'idle', percent: 0, error: null });
  return startVoiceDownload();
}

// Resumes a paused download (the same as starting it: the saved parts are used).
export function resumeVoiceDownload(): Promise<void> {
  return startVoiceDownload();
}

function isPauseError(error: unknown): boolean {
  return error instanceof Error && error.name === 'PauseError';
}

let enginePromise: Promise<TtsEngine> | null = null;
// Set by Re-download: the next load removes the downloaded model and downloads it again.
let overwriteNext = false;
// The model the engine was made for; a different chosen voice makes a new engine.
let engineModelId: string | null = null;

// Downloads the chosen voice if it is not on the phone yet, reporting progress as a percent, then loads it.
function getEngine(onPreparing: (percent: number | null) => void): Promise<TtsEngine> {
  const voice = getSelectedVoice();
  if (!enginePromise || engineModelId !== voice.modelId) {
    engineModelId = voice.modelId;
    enginePromise = (async () => {
      onPreparing(0);
      const overwrite = overwriteNext;
      overwriteNext = false;
      try {
        const { root, tts, download } = await loadSherpa();
        // The voice is downloaded by the person (from the voice settings or the mic drawer), not shipped with the app.
        // The model list comes from GitHub, which can answer with an empty list (rate limit). Then the list is read again, once.
        const ensure = () =>
          download.ensureModel(download.ModelCategory.Tts, voice.modelId, {
            overwrite,
            onProgress: (progress) => onPreparing(Math.round(progress.percent)),
          });
        let ready;
        try {
          ready = await ensure();
        } catch (error) {
          if (!(error instanceof Error) || !error.message.startsWith("Unknown model id")) throw error;
          await download.refreshModels(download.ModelCategory.Tts, { forceRefresh: true });
          ready = await ensure();
        }
        const modelPath = root.fileModelPath(ready.localPath);
        return await tts.createTTS({ modelPath, modelType: voice.engine, numThreads: 2 });
      } finally {
        onPreparing(null);
      }
    })();
    // A failed load is retried on the next tap.
    enginePromise.catch(() => {
      enginePromise = null;
      engineModelId = null;
    });
  }
  return enginePromise;
}

// Reads the steps one after another on the Android phone. Returns a stop function; calling it cancels the reading at once.
export function readAloud(steps: string[], handlers: ReadAloudHandlers): () => void {
  if (Platform.OS === 'web') {
    handlers.onError(VOICE_UNAVAILABLE);
    handlers.onDone();
    return () => undefined;
  }

  let cancelled = false;
  let player: AudioPlayer | null = null;
  let playingFile: string | null = null;
  // Each read gets its own file names, so a step made ahead never overwrites one that is playing.
  const runTag = `${Date.now()}`;

  const removeFile = (path: string) => {
    void FileSystem.deleteAsync(`file://${path}`, { idempotent: true }).catch(() => undefined);
  };

  const release = () => {
    if (player) {
      player.remove();
      player = null;
    }
    if (playingFile) {
      removeFile(playingFile);
      playingFile = null;
    }
  };

  // Makes the audio of one step and saves it to a file. Resolves to the file path.
  const synthesize = async (text: string, index: number): Promise<string> => {
    await startVoiceDownload();
    const engine = await getEngine(reportProgress);
    const audio = await engine.generateSpeech(text, { sid: getSelectedVoice().sid, speed: readSpeed });
    const path = `${FileSystem.cacheDirectory ?? ''}read-aloud-${runTag}-${index}.wav`.replace(/^file:\/\//, '');
    const { tts } = await loadSherpa();
    await tts.saveAudioToFile(audio, path);
    return path;
  };

  // Plays step `index`. Its audio is either already being made (`ready`) or is made now. While it plays, the next step is
  // made, so the next step starts without waiting.
  const speakAt = async (index: number, ready?: Promise<string>): Promise<void> => {
    if (cancelled) return;
    if (index >= steps.length) {
      handlers.onDone();
      return;
    }
    try {
      const path = await (ready ?? synthesize(steps[index], index));
      if (cancelled) {
        removeFile(path);
        return;
      }
      // A slow pause before each step is spoken, so the steps are not read one on top of the other.
      await new Promise((resolve) => setTimeout(resolve, STEP_PAUSE_MS));
      if (cancelled) {
        removeFile(path);
        return;
      }

      // The next step is made while this one plays.
      let nextReady: Promise<string> | undefined;
      if (index + 1 < steps.length) {
        nextReady = synthesize(steps[index + 1], index + 1);
        nextReady.catch(() => undefined);
      }

      release();
      playingFile = path;
      player = createAudioPlayer({ uri: `file://${path}` });
      player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish && !cancelled) {
          release();
          void speakAt(index + 1, nextReady);
        }
      });
      player.play();
      // Reported only once the sound is playing, so the mic shows a loading state until then.
      handlers.onStep(index);
    } catch (error) {
      if (!cancelled) {
        handlers.onError(error instanceof Error ? error.message : 'Could not read the steps');
        handlers.onDone();
      }
    }
  };

  void speakAt(0);

  return () => {
    cancelled = true;
    release();
    handlers.onDone();
  };
}
