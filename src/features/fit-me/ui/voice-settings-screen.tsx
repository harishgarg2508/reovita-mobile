import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog } from '@shared/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Font } from '@shared/ui/theme';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { READ_SPEEDS, getReadSpeed, saveReadSpeed, checkVoiceInstalled, getVoiceState, pauseVoiceDownload, redownloadVoice, resumeVoiceDownload, startVoiceDownload, subscribeVoice } from '../model/read-aloud';
import { formatBytes, voiceStorageBytes } from '../model/voice-models';
import { useClearTimetable, useTimetableWeek } from '../model/timetable-api';
import { getSelectedVoice } from '../model/voice-catalog';
import { FIT_ME_RADIUS, FIT_ME_SPACE, FIT_ME_TOKENS, type FitMeTokens } from './fit-me.tokens';

// Settings for the read-aloud voice models, as a full screen: which model is in use, its download progress, and the storage it takes.
export function VoiceSettingsScreen() {
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
    storage === undefined
      ? 'Checking…'
      : storage === null || storage === 0
        ? 'Not downloaded yet'
        : formatBytes(storage);

  const download = () => {
    startVoiceDownload().catch(() => undefined);
  };

  // Resumes from the parts already downloaded.
  const resume = () => {
    resumeVoiceDownload().catch(() => undefined);
  };

  const styles = makeStyles(t);
  const clearTimetable = useClearTimetable();
  const week = useTimetableWeek();
  // A timetable exists only when the week has a goal; without one there is nothing to clear.
  const hasTimetable = week.data !== undefined && week.data.goal !== null;
  const [confirmClear, setConfirmClear] = useState(false);
  const [readSpeedNow, setReadSpeedNow] = useState(getReadSpeed());

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          onPress={() => goBackOr(router, '/(app)/fit-me/week' as Href)}
          style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" size={20} color={t.ink} />
        </Pressable>
        <Text style={styles.title}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Read-aloud voice</Text>
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <View style={styles.iconBox}>
                <Ionicons name="mic-outline" size={20} color={t.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.name}>English voice pack</Text>
                <Text style={styles.muted}>Reads the exercise steps aloud.</Text>
              </View>
            </View>

            <View style={styles.facts}>
              <Row label="Download size" value={getSelectedVoice().approxSize} styles={styles} />
              <Row label="Storage used" value={storageText} styles={styles} />
              <Row label="Status" value={statusText(voice.status, voice.percent)} styles={styles} highlight={voice.status === 'ready'} />
            </View>

            {voice.status === 'downloading' || voice.status === 'paused' ? (
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.max(2, voice.percent)}%` }]} />
              </View>
            ) : null}

            {voice.status === 'error' && voice.error ? <Text style={styles.error}>{voice.error}</Text> : null}

            {voice.status === 'ready' ? (
              <>
                <View style={styles.inUse}>
                  <Ionicons name="checkmark-circle" size={16} color="#166534" />
                  <Text style={styles.inUseText}>In use for read-aloud</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    redownloadVoice().catch(() => undefined);
                  }}
                  style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
                  <Ionicons name="refresh-outline" size={16} color={t.ink} />
                  <Text style={styles.secondaryText}>Re-download</Text>
                </Pressable>
              </>
            ) : voice.status === 'downloading' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  pauseVoiceDownload().catch(() => undefined);
                }}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                <Ionicons name="pause" size={16} color={t.onAccent} />
                <Text style={styles.primaryText}>Pause</Text>
              </Pressable>
            ) : Platform.OS === 'web' ? (
              <Text style={styles.muted}>This voice runs in the Android app only. Open the app on your phone to download it.</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={voice.status === 'paused' ? resume : download}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                <Ionicons name={voice.status === 'paused' ? 'play' : 'cloud-download-outline'} size={16} color={t.onAccent} />
                <Text style={styles.primaryText}>
                  {voice.status === 'paused' ? 'Resume' : voice.status === 'error' ? 'Try again' : 'Download'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Reading speed</Text>
          <View style={styles.card}>
            <Text style={styles.muted}>Choose how fast the steps are read. 1x is normal speed.</Text>
            <View style={styles.speedRow}>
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
                    style={[styles.speedChip, on && styles.speedChipOn]}>
                    <Text style={[styles.speedText, on && styles.speedTextOn]}>{speed}x</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Timetable</Text>
          <View style={styles.card}>
            <Text style={styles.name}>Clear the current timetable</Text>
            <Text style={styles.muted}>
              {hasTimetable ? 'Removes the timetable you made. You can make a new one at any time.' : 'There is no timetable to clear.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !hasTimetable }}
              onPress={() => setConfirmClear(true)}
              disabled={!hasTimetable || clearTimetable.isPending}
              style={({ pressed }) => [styles.clear, !hasTimetable && styles.clearDisabled, pressed && hasTimetable && styles.pressed]}>
              <Text style={[styles.clearText, !hasTimetable && styles.clearTextDisabled]}>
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
  if (status === 'ready') return 'Ready';
  if (status === 'error') return 'Failed';
  return 'Not downloaded';
}

type Styles = ReturnType<typeof makeStyles>;

function Row({ label, value, styles, highlight }: { label: string; value: string; styles: Styles; highlight?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, highlight && styles.rowValueOk]}>{value}</Text>
    </View>
  );
}

function makeStyles(t: FitMeTokens) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.canvasMid },
    bar: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm, paddingHorizontal: FIT_ME_SPACE.lg, paddingBottom: FIT_ME_SPACE.sm },
    roundBtn: {
      width: 40,
      height: 40,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    title: { fontFamily: Font.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: t.ink },
    body: { paddingHorizontal: FIT_ME_SPACE.lg, paddingTop: FIT_ME_SPACE.sm, gap: FIT_ME_SPACE.md },
    sectionLabel: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: t.inkMuted },
    card: {
      borderRadius: FIT_ME_RADIUS.card,
      borderWidth: 1,
      borderColor: t.borderSoft,
      backgroundColor: t.surfaceCard,
      padding: FIT_ME_SPACE.md,
      gap: FIT_ME_SPACE.md,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm },
    iconBox: {
      width: 44,
      height: 44,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: t.borderSoft,
      backgroundColor: t.surfaceButton,
    },
    name: { fontFamily: Font.semibold, fontSize: 16, lineHeight: 21, color: t.ink },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    rows: { gap: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: FIT_ME_SPACE.sm },
    rowLabel: { fontFamily: Font.regular, fontSize: 13.5, lineHeight: 19, color: t.inkMuted },
    rowValue: { fontFamily: Font.semibold, fontSize: 13.5, lineHeight: 19, color: t.ink, textAlign: 'right', flexShrink: 1 },
    rowValueOk: { color: '#166534' },
    track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surfaceButton },
    fill: { height: 8, borderRadius: 4, backgroundColor: t.accent },
    error: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: '#DC2626' },
    inUse: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: FIT_ME_RADIUS.pill,
      backgroundColor: '#DCFCE7',
    },
    inUseText: { fontFamily: Font.semibold, fontSize: 13, lineHeight: 18, color: '#166534' },
    primary: {
      height: 48,
      borderRadius: FIT_ME_RADIUS.pill,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: FIT_ME_SPACE.xs,
      backgroundColor: t.accent,
    },
    primaryText: { fontFamily: Font.semibold, fontSize: 15, lineHeight: 20, color: t.onAccent },
    secondary: { height: 44, borderRadius: FIT_ME_RADIUS.pill, borderWidth: 1, borderColor: t.borderSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: FIT_ME_SPACE.xs, backgroundColor: t.surfaceButton },
    secondaryText: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: t.ink },
    pressed: { opacity: 0.85 },
    speedRow: { flexDirection: 'row', gap: 8 },
    speedChip: { flex: 1, height: 40, borderRadius: FIT_ME_RADIUS.pill, borderWidth: 1, borderColor: t.borderSoft, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceButton },
    speedChipOn: { backgroundColor: t.accent, borderColor: t.accent },
    speedText: { fontFamily: Font.semibold, fontSize: 14, color: t.ink },
    speedTextOn: { color: t.onAccent },
    clear: { height: 44, borderRadius: FIT_ME_RADIUS.pill, borderWidth: 1, borderColor: '#DC2626', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    clearText: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: '#DC2626' },
    section: { gap: FIT_ME_SPACE.sm },
    sectionTitle: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19, color: t.inkMuted, paddingHorizontal: 4 },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm },
    flex: { flex: 1, gap: 2 },
    facts: { gap: 0, borderTopWidth: 1, borderTopColor: t.borderSoft },
    clearDisabled: { borderColor: t.borderSoft, backgroundColor: t.surfaceButton },
    clearTextDisabled: { color: t.inkMuted },
    chipRow: { flexDirection: 'row', gap: 8 },
    filterChip: { height: 34, paddingHorizontal: 14, borderRadius: FIT_ME_RADIUS.pill, borderWidth: 1, borderColor: '#000000', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
    filterChipOn: { backgroundColor: '#000000' },
    filterText: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18, color: '#000000' },
    filterTextOn: { color: '#FFFFFF' },
    voiceRow: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm, paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.borderSoft },
    voiceUse: { height: 40, paddingHorizontal: 18 },
  });
}
