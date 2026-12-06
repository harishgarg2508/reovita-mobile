import AsyncStorage from '@react-native-async-storage/async-storage';

// The workout music: four royalty-free tracks from Pixabay (Pixabay content licence, free for use in apps, no attribution required).
// Nothing is bundled or saved on the phone: each track streams from its address, and the person picks one in the settings.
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

// The address the player streams a track from.
export function trackSource(track: WorkoutTrack): string {
  return track.url;
}

export async function loadMusicChoice(): Promise<MusicChoice> {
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
