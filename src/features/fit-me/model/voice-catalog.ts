import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// The read-aloud voices the person can choose from. On the phone each voice runs in the sherpa-onnx library; voices that share a
// model file (the four Kitten voices) are downloaded once. On web only the Kokoro voice is available.
export type VoiceGender = 'female' | 'male';

export interface VoiceOption {
  id: string;
  label: string;
  gender: VoiceGender;
  // The model file in the sherpa-onnx release (phone) or on Hugging Face (web).
  modelId: string;
  engine: 'vits' | 'kitten' | 'kokoro';
  // The speaker inside the model.
  sid: number;
  approxSize: string;
}

// The one read-aloud voice: Piper Low (Amy), a small English voice that runs on the Android phone (sherpa-onnx, CPU).
const PIPER_LOW: VoiceOption = {
  id: 'piper-low-amy',
  label: 'Piper Low (Amy)',
  gender: 'female',
  modelId: 'vits-piper-en_US-amy-low-int8',
  engine: 'vits',
  sid: 0,
  approxSize: 'About 21 MB',
};

// Every voice the app offers. Only the Android phone runs it.
export const ALL_VOICES: VoiceOption[] = [PIPER_LOW];

// Whether this platform can run the voice.
export function runsHere(voice: VoiceOption): boolean {
  return Platform.OS !== 'web' && voice.engine === 'vits';
}

// The voices this platform can run (the ones that can be chosen and used).
export const VOICES: VoiceOption[] = ALL_VOICES.filter(runsHere);

const STORAGE_KEY = 'fit-me.read-aloud-voice';
let selected: VoiceOption = PIPER_LOW;

export function getSelectedVoice(): VoiceOption {
  return selected;
}

// Reads the voice the person chose last time. Keeps the first voice when nothing was chosen or the choice is no longer offered.
export async function loadSavedVoice(): Promise<VoiceOption> {
  try {
    const id = await AsyncStorage.getItem(STORAGE_KEY);
    const found = VOICES.find((voice) => voice.id === id);
    if (found) selected = found;
  } catch {
    // Storage unavailable: the first voice is used.
  }
  return selected;
}

// Saves and selects a voice. Returns it, or null when the id is not offered on this platform.
export async function saveVoice(id: string): Promise<VoiceOption | null> {
  const found = VOICES.find((voice) => voice.id === id);
  if (!found) return null;
  selected = found;
  await AsyncStorage.setItem(STORAGE_KEY, id).catch(() => undefined);
  return found;
}

export function genderLabel(gender: VoiceGender): string {
  return gender === 'female' ? 'Female' : 'Male';
}
