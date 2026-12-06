import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

// The workout music: four royalty-free tracks from Pixabay (Pixabay content licence, free for use in apps, no attribution required).
// Nothing is bundled in the app: each track is streamed from its address, and the person picks one in the settings.
export interface WorkoutTrack {
  id: string;
  title: string;
  by: string;
  url: string;
}

export const WORKOUT_TRACKS: WorkoutTrack[] = [
  { id: 'lofi', title: 'Workout (lofi)', by: 'Sub_Clair', url: 'https://cdn.pixabay.com/download/audio/2026/08/09/audio_a70ad2bf72.mp3?filename=sub_clair-workout-582375.mp3' },
  { id: 'alt-hiphop', title: 'Alternative hip hop workout', by: 'Sub_Clair', url: 'https://cdn.pixabay.com/download/audio/2026/11/21/audio_5f9931ca58.mp3?filename=sub_clair-workout-640226.mp3' },
  { id: 'trap', title: 'Workout music (trap)', by: 'AtlasAudio', url: 'https://cdn.pixabay.com/download/audio/2026/04/24/audio_93e472fd55.mp3?filename=atlasaudio-workout-workout-music-518096.mp3' },
  { id: 'orchestral', title: 'Fitness workout (orchestral)', by: 'AtlasAudio', url: 'https://cdn.pixabay.com/download/audio/2026/09/18/audio_aa5ae879f2.mp3?filename=atlasaudio-fitness-workout-606254.mp3' },
];

export interface MusicChoice {
  enabled: boolean;
  trackId: string;
}

const KEY = 'fit-me.workout-music';
let choice: MusicChoice = { enabled: true, trackId: WORKOUT_TRACKS[0].id };

export function getMusicChoice(): MusicChoice {
  return choice;
}

export function selectedTrack(): WorkoutTrack {
  return WORKOUT_TRACKS.find((track) => track.id === choice.trackId) ?? WORKOUT_TRACKS[0];
}

// Tracks the person downloaded to the phone. Downloads are made only when the person taps the download button.
const MUSIC_DIR = `${FileSystem.documentDirectory ?? ''}workout-music/`;
const downloaded = new Set<string>();

function localPath(track: WorkoutTrack): string {
  return `${MUSIC_DIR}${track.id}.mp3`;
}

// The file the player uses: the downloaded copy when there is one, otherwise the stream.
export function trackSource(track: WorkoutTrack): string {
  return downloaded.has(track.id) ? localPath(track) : track.url;
}

export function isTrackDownloaded(track: WorkoutTrack): boolean {
  return downloaded.has(track.id);
}

export function canDownloadTracks(): boolean {
  return Platform.OS !== 'web' && !!FileSystem.documentDirectory;
}

async function refreshDownloads(): Promise<void> {
  if (!canDownloadTracks()) return;
  await Promise.all(
    WORKOUT_TRACKS.map(async (track) => {
      const info = await FileSystem.getInfoAsync(localPath(track)).catch(() => null);
      if (info?.exists) downloaded.add(track.id);
    }),
  );
}

export async function downloadTrack(track: WorkoutTrack): Promise<void> {
  if (!canDownloadTracks()) throw new Error('Downloads work in the installed app only.');
  await FileSystem.makeDirectoryAsync(MUSIC_DIR, { intermediates: true });
  const result = await FileSystem.downloadAsync(track.url, localPath(track));
  if (result.status !== 200) {
    await FileSystem.deleteAsync(localPath(track), { idempotent: true }).catch(() => undefined);
    throw new Error('The music could not be downloaded. Check the connection and try again.');
  }
  downloaded.add(track.id);
}

export async function loadMusicChoice(): Promise<MusicChoice> {
  await refreshDownloads();
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MusicChoice>;
      choice = {
        enabled: parsed.enabled ?? true,
        trackId: WORKOUT_TRACKS.some((track) => track.id === parsed.trackId) ? (parsed.trackId as string) : WORKOUT_TRACKS[0].id,
      };
    }
  } catch {
    // Storage unavailable: the defaults are used.
  }
  return choice;
}

export async function saveMusicChoice(next: Partial<MusicChoice>): Promise<void> {
  choice = { ...choice, ...next };
  await AsyncStorage.setItem(KEY, JSON.stringify(choice)).catch(() => undefined);
}
