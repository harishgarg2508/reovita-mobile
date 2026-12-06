import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog } from '@shared/ui';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Font } from '@shared/ui/theme';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { READ_SPEEDS, getReadSpeed, saveReadSpeed, checkVoiceInstalled, getVoiceState, pauseVoiceDownload, redownloadVoice, resumeVoiceDownload, startVoiceDownload, subscribeVoice } from '../model/read-aloud';
import { formatBytes, voiceStorageBytes } from '../model/voice-models';
import { useClearTimetable, useTimetableWeek } from '../model/timetable-api';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import {
  WORKOUT_TRACKS,
  canDownloadTracks,
  downloadTrack,
  getMusicChoice,
  isTrackDownloaded,
  loadMusicChoice,
  saveMusicChoice,
  trackSource,
  type WorkoutTrack,
} from '../model/workout-music';
import { getSelectedVoice } from '../model/voice-catalog';
import { FIT_ME_RADIUS, FIT_ME_SPACE, FIT_ME_TOKENS, type FitMeTokens } from './fit-me.tokens';
import { PinkSwitch } from './pink-switch';

const DANGER = '#DC2626';

// Settings for Fit me: the read-aloud voice, the reading speed, the workout music and the timetable.
// Drawn with the same Fit me tokens and components as the week screen: glass cards, pill buttons, the pink accent.
export function VoiceSettingsScreen() {
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  const s = useMemo(() => makeStyles(t), [t]);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Voice
  const voice = useSyncExternalStore(subscribeVoice, getVoiceState, getVoiceState);
  // undefined while loading; null when the storage cannot be read.
  const [storage, setStorage] = useState<number | null | undefined>(undefined);

  // The status is read from what is already stored, so a voice from an earlier visit shows as ready.
  useEffect(() => {
    void checkVoiceInstalled();
  }, []);

  // The storage is read when the screen opens and whenever the download changes state.
  useEffect(() => {
    let active = true;
    voiceStorageBytes()
      .then((bytes) => {
        if (active) setStorage(bytes);
      })
      .catch(() => {
        if (active) setStorage(null);
      });
    return () => {
      active = false;
    };
  }, [voice.status]);

  const storageText =
    storage === undefined ? 'Checking…' : storage === null || storage === 0 ? 'Not downloaded yet' : formatBytes(storage);

  const download = () => {
    startVoiceDownload().catch(() => undefined);
  };

  // Resumes from the parts already downloaded.
  const resume = () => {
    resumeVoiceDownload().catch(() => undefined);
  };

  // Timetable
  const clearTimetable = useClearTimetable();
  const week = useTimetableWeek();
  // A timetable exists only when the week has a goal; without one there is nothing to clear.
  const hasTimetable = week.data !== undefined && week.data.goal !== null;
  const [confirmClear, setConfirmClear] = useState(false);

  // Reading speed
  const [readSpeedNow, setReadSpeedNow] = useState(getReadSpeed());

  // Workout music: on or off, and the track. A preview plays the track once a person taps it.
  const [music, setMusic] = useState(getMusicChoice());
  const previewRef = useRef<AudioPlayer | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  // Which track is being saved to the phone, and when a save fails.
  const [savingTrack, setSavingTrack] = useState<string | null>(null);
  const [musicError, setMusicError] = useState<string | null>(null);
  // Bumped after a save so the rows show what is on the phone now.
  const [, setSavedTick] = useState(0);
  const canDownload = canDownloadTracks();

  useEffect(() => {
    void loadMusicChoice().then((choice) => {
      setMusic(choice);
      setSavedTick((n) => n + 1);
    });
    return () => {
      previewRef.current?.remove();
      previewRef.current = null;
    };
  }, []);

  function preview(id: string, track: WorkoutTrack) {
    previewRef.current?.remove();
    if (previewing === id) {
      previewRef.current = null;
      setPreviewing(null);
      return;
    }
    const player = createAudioPlayer({ uri: trackSource(track) });
    player.play();
    previewRef.current = player;
    setPreviewing(id);
  }

  function saveTrack(track: WorkoutTrack) {
    setMusicError(null);
    setSavingTrack(track.id);
    downloadTrack(track)
      .catch((error: unknown) => {
        setMusicError(error instanceof Error ? error.message : 'The music could not be saved.');
      })
      .finally(() => {
        setSavingTrack(null);
        setSavedTick((n) => n + 1);
      });
  }

  const voiceReady = voice.status === 'ready';

  return (
    <View style={[s.screen, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <View style={s.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          onPress={() => goBackOr(router, '/(app)/fit-me/week' as Href)}
          style={({ pressed }) => [s.round, pressed && s.pressed]}>
          <Ionicons name="chevron-back" size={20} color={t.ink} />
        </Pressable>
        <Text style={s.title}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        {/* Read-aloud voice: the status first, then what it takes and the one action. */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Read-aloud voice</Text>
          <View style={s.card}>
            <View style={s.voiceHead}>
              <View style={[s.iconBox, voiceReady && s.iconBoxOn]}>
                <Ionicons name={voiceReady ? 'mic' : 'mic-outline'} size={22} color={voiceReady ? t.onAccent : t.accent} />
              </View>
              <View style={s.flex}>
                <Text style={s.name}>English voice pack</Text>
                <Text style={[s.status, voiceReady && s.statusOk]}>{statusText(voice.status, voice.percent)}</Text>
              </View>
            </View>

            {voice.status === 'downloading' || voice.status === 'paused' ? (
              <View style={s.track}>
                <View style={[s.fill, { width: `${Math.max(2, voice.percent)}%` }]} />
              </View>
            ) : null}

            {voice.status === 'error' && voice.error ? <Text style={s.error}>{voice.error}</Text> : null}

            <View style={s.facts}>
              <Row label="Download size" value={getSelectedVoice().approxSize} styles={s} />
              <Row label="Storage used" value={storageText} styles={s} />
            </View>

            {voiceReady ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  redownloadVoice().catch(() => undefined);
                }}
                style={({ pressed }) => [s.secondary, pressed && s.pressed]}>
                <Ionicons name="refresh-outline" size={16} color={t.ink} />
                <Text style={s.secondaryText}>Re-download</Text>
              </Pressable>
            ) : voice.status === 'downloading' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  pauseVoiceDownload().catch(() => undefined);
                }}
                style={({ pressed }) => [s.primary, pressed && s.pressed]}>
                <Ionicons name="pause" size={16} color={t.onAccent} />
                <Text style={s.primaryText}>Pause</Text>
              </Pressable>
            ) : Platform.OS === 'web' ? (
              <Text style={s.muted}>This voice runs in the Android app only. Open the app on your phone to download it.</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={voice.status === 'paused' ? resume : download}
                style={({ pressed }) => [s.primary, pressed && s.pressed]}>
                <Ionicons name={voice.status === 'paused' ? 'play' : 'cloud-download-outline'} size={16} color={t.onAccent} />
                <Text style={s.primaryText}>
                  {voice.status === 'paused' ? 'Resume' : voice.status === 'error' ? 'Try again' : 'Download'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Reading speed: one row of pill options, the chosen one filled. */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Reading speed</Text>
          <View style={s.card}>
            <Text style={s.muted}>How fast the steps are read. 1x is normal speed.</Text>
            <View style={s.speedRow}>
              {READ_SPEEDS.map((speed) => {
                const on = speed === readSpeedNow;
                return (
                  <Pressable
                    key={speed}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setReadSpeedNow(speed);
                      void saveReadSpeed(speed);
                    }}
                    style={({ pressed }) => [s.speedChip, on && s.speedChipOn, pressed && s.pressed]}>
                    <Text style={[s.speedText, on && s.speedTextOn]}>{speed}x</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Workout music: the switch, then the tracks. A track can be previewed, chosen and saved to the phone. */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Workout music</Text>
          <View style={s.card}>
            <View style={s.switchRow}>
              <View style={s.flex}>
                <Text style={s.name}>Play music during a workout</Text>
                <Text style={s.muted}>{music.enabled ? 'On' : 'Off'}</Text>
              </View>
              <PinkSwitch
                accessibilityLabel="Play music during a workout"
                value={music.enabled}
                onValueChange={(enabled) => {
                  void saveMusicChoice({ enabled });
                  setMusic((c) => ({ ...c, enabled }));
                }}
              />
            </View>

            <View style={s.trackList}>
              {WORKOUT_TRACKS.map((track) => {
                const selected = track.id === music.trackId;
                const playing = previewing === track.id;
                const saved = isTrackDownloaded(track);
                const saving = savingTrack === track.id;
                return (
                  <View key={track.id} style={[s.trackRow, selected && s.trackRowOn]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`Choose ${track.title}`}
                      onPress={() => {
                        void saveMusicChoice({ trackId: track.id });
                        setMusic((c) => ({ ...c, trackId: track.id }));
                      }}
                      style={s.trackPick}>
                      <View style={[s.radio, { borderColor: selected ? t.accent : t.borderSoft }]}>
                        {selected ? <View style={[s.radioDot, { backgroundColor: t.accent }]} /> : null}
                      </View>
                      <View style={s.flex}>
                        <Text style={s.trackTitle}>{track.title}</Text>
                        <Text style={s.muted}>{saved ? `${track.by} · Saved on this phone` : track.by}</Text>
                      </View>
                    </Pressable>

                    {canDownload ? (
                      saved ? (
                        <View accessibilityLabel={`${track.title} is saved on this phone`} style={s.iconBtn}>
                          <Ionicons name="checkmark-circle" size={22} color={t.accent} />
                        </View>
                      ) : saving ? (
                        <View style={s.iconBtn}>
                          <ActivityIndicator color={t.accent} />
                        </View>
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Download ${track.title}`}
                          disabled={savingTrack !== null}
                          onPress={() => saveTrack(track)}
                          style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}>
                          <Ionicons name="cloud-download-outline" size={20} color={t.ink} />
                        </Pressable>
                      )
                    ) : null}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={playing ? `Stop preview of ${track.title}` : `Preview ${track.title}`}
                      onPress={() => preview(track.id, track)}
                      style={({ pressed }) => [s.iconBtn, s.iconBtnFilled, pressed && s.pressed]}>
                      <Ionicons name={playing ? 'pause' : 'play'} size={16} color={t.ink} />
                    </Pressable>
                  </View>
                );
              })}
            </View>

            {musicError ? <Text style={s.error}>{musicError}</Text> : null}
            {!canDownload ? <Text style={s.muted}>Tracks play by streaming here. Saving to the phone works in the installed app.</Text> : null}
          </View>
        </View>

        {/* Timetable: a quiet danger row, separated from the rest. */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Timetable</Text>
          <View style={s.card}>
            <Text style={s.name}>Clear the current timetable</Text>
            <Text style={s.muted}>
              {hasTimetable ? 'Removes the timetable you made. You can make a new one at any time.' : 'There is no timetable to clear.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !hasTimetable }}
              onPress={() => setConfirmClear(true)}
              disabled={!hasTimetable || clearTimetable.isPending}
              style={({ pressed }) => [s.clear, !hasTimetable && s.clearDisabled, pressed && hasTimetable && s.pressed]}>
              <Text style={[s.clearText, !hasTimetable && s.clearTextDisabled]}>
                {clearTimetable.isPending ? 'Clearing…' : 'Clear current timetable'}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={confirmClear}
        title="Clear your timetable?"
        message="The timetable you made is removed. You can make a new one afterwards."
        confirmLabel="Clear"
        destructive
        busy={clearTimetable.isPending}
        onConfirm={() => {
          clearTimetable.mutate(undefined, { onSettled: () => setConfirmClear(false) });
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </View>
  );
}

function statusText(status: string, percent: number): string {
  if (status === 'downloading') return `Downloading ${percent}%`;
  if (status === 'paused') return `Paused at ${percent}%`;
  if (status === 'ready') return 'Ready to read aloud';
  if (status === 'error') return 'Failed';
  return 'Not downloaded';
}

type Styles = ReturnType<typeof makeStyles>;

function Row({ label, value, styles }: { label: string; value: string; styles: Styles }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function makeStyles(t: FitMeTokens) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.canvasMid },
    bar: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm, paddingHorizontal: FIT_ME_SPACE.lg, paddingBottom: FIT_ME_SPACE.sm },
    round: {
      width: 40,
      height: 40,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    title: { fontFamily: Font.semibold, fontSize: 26, lineHeight: 32, color: t.ink },
    body: { paddingHorizontal: FIT_ME_SPACE.lg, paddingTop: FIT_ME_SPACE.xs, gap: FIT_ME_SPACE.lg },
    section: { gap: FIT_ME_SPACE.xs },
    sectionTitle: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: t.inkMuted, paddingHorizontal: FIT_ME_SPACE.xxs },
    card: {
      borderRadius: FIT_ME_RADIUS.card,
      borderWidth: 1,
      borderColor: t.borderSoft,
      backgroundColor: t.surfaceCard,
      padding: FIT_ME_SPACE.md,
      gap: FIT_ME_SPACE.sm,
    },
    flex: { flex: 1, gap: 2 },
    name: { fontFamily: Font.semibold, fontSize: 16, lineHeight: 21, color: t.ink },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    pressed: { opacity: 0.85 },
    error: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: DANGER },

    // Voice
    voiceHead: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm },
    iconBox: {
      width: 48,
      height: 48,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: t.borderSoft,
      backgroundColor: t.surfaceButton,
    },
    iconBoxOn: { backgroundColor: t.accent, borderColor: t.accent },
    status: { fontFamily: Font.medium, fontSize: 14, lineHeight: 19, color: t.inkMuted },
    statusOk: { color: t.accent },
    track: { height: 8, borderRadius: FIT_ME_RADIUS.pill, overflow: 'hidden', backgroundColor: t.surfaceCount },
    fill: { height: 8, borderRadius: FIT_ME_RADIUS.pill, backgroundColor: t.accent },
    facts: { borderTopWidth: 1, borderTopColor: t.borderSoft },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: FIT_ME_SPACE.sm, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: t.borderSoft },
    rowLabel: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19, color: t.inkMuted },
    rowValue: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: t.ink, textAlign: 'right', flexShrink: 1 },
    primary: {
      height: 52,
      borderRadius: FIT_ME_RADIUS.pill,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: FIT_ME_SPACE.xs,
      backgroundColor: t.accent,
    },
    primaryText: { fontFamily: Font.bold, fontSize: 16, lineHeight: 20, color: t.onAccent },
    secondary: {
      height: 46,
      borderRadius: FIT_ME_RADIUS.pill,
      borderWidth: 1,
      borderColor: t.borderSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: FIT_ME_SPACE.xs,
      backgroundColor: t.surfaceButton,
    },
    secondaryText: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: t.ink },

    // Speed: pill options in a row, the chosen one in the accent.
    speedRow: { flexDirection: 'row', gap: FIT_ME_SPACE.xs },
    speedChip: {
      flex: 1,
      height: 42,
      borderRadius: FIT_ME_RADIUS.pill,
      borderWidth: 1,
      borderColor: t.borderSoft,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
    },
    speedChipOn: { backgroundColor: t.accent, borderColor: t.accent },
    speedText: { fontFamily: Font.semibold, fontSize: 14, color: t.ink },
    speedTextOn: { color: t.onAccent },

    // Music
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm },
    trackList: { gap: FIT_ME_SPACE.xs },
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      padding: 6,
      paddingRight: FIT_ME_SPACE.xs,
      borderRadius: FIT_ME_RADIUS.lg,
      borderWidth: 1,
      borderColor: t.borderSoft,
      backgroundColor: t.surfaceButton,
    },
    trackRowOn: { borderColor: t.accent },
    trackPick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm, paddingVertical: 6, paddingLeft: 6 },
    trackTitle: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: t.ink },
    radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    radioDot: { width: 10, height: 10, borderRadius: 5 },
    iconBtn: { width: 40, height: 40, borderRadius: FIT_ME_RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
    iconBtnFilled: { backgroundColor: t.surfaceCard, borderWidth: 1, borderColor: t.borderSoft },

    // Timetable
    clear: {
      height: 46,
      borderRadius: FIT_ME_RADIUS.pill,
      borderWidth: 1,
      borderColor: DANGER,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: FIT_ME_SPACE.xxs,
    },
    clearDisabled: { borderColor: t.borderSoft, backgroundColor: t.surfaceButton },
    clearText: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: DANGER },
    clearTextDisabled: { color: t.inkMuted },
  });
}
