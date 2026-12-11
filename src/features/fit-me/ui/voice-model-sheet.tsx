import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSyncExternalStore } from 'react';

import { BottomSheet } from '@shared/ui/bottom-sheet';
import { Font } from '@shared/ui/theme';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { getVoiceState, startVoiceDownload, subscribeVoice } from '../model/read-aloud';
import { FIT_ME_RADIUS, FIT_ME_SPACE, FIT_ME_TOKENS } from './fit-me.tokens';

// What the person needs to know before the voice is downloaded, per platform.
function sizeNote(): string {
  if (Platform.OS === 'web') return 'About 90 MB, downloaded once into this browser.';
  return 'About 103 MB, downloaded once to this phone.';
}

// The voice model drawer. It opens from the mic in an exercise. The download keeps going if the drawer is closed.
export function VoiceModelSheet({ visible, onClose, onRead }: { visible: boolean; onClose: () => void; onRead: () => void }) {
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  const voice = useSyncExternalStore(subscribeVoice, getVoiceState, getVoiceState);

  const download = () => {
    startVoiceDownload().catch(() => undefined);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} handleColor={t.handle}>
      <View style={styles.wrap}>
        <View style={styles.header}>
          <View style={[styles.iconBox, { backgroundColor: t.surfaceButton, borderColor: t.borderSoft }]}>
            <Ionicons name="mic-outline" size={20} color={t.accent} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.title, { color: t.ink }]}>Read-aloud voice</Text>
            <Text style={[styles.body, { color: t.inkMuted }]}>{sizeNote()}</Text>
          </View>
        </View>

        {voice.status === 'downloading' ? (
          <View style={{ gap: 8 }}>
            <View style={[styles.track, { backgroundColor: t.surfaceButton }]}>
              <View style={[styles.fill, { width: `${Math.max(2, voice.percent)}%`, backgroundColor: t.accent }]} />
            </View>
            <Text style={[styles.body, { color: t.inkMuted }]}>
              Downloading, {voice.percent}%. You can close this; it keeps going in the background.
            </Text>
          </View>
        ) : null}

        {voice.status === 'error' && voice.error ? <Text style={[styles.body, { color: '#DC2626' }]}>{voice.error}</Text> : null}

        {voice.status === 'ready' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onRead();
              onClose();
            }}
            style={({ pressed }) => [styles.primary, { backgroundColor: t.accent }, pressed && styles.pressed]}>
            <Ionicons name="play" size={16} color={t.onAccent} />
            <Text style={[styles.primaryText, { color: t.onAccent }]}>Read the steps</Text>
          </Pressable>
        ) : voice.status === 'downloading' ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={download}
            style={({ pressed }) => [styles.primary, { backgroundColor: t.accent }, pressed && styles.pressed]}>
            <Ionicons name="cloud-download-outline" size={16} color={t.onAccent} />
            <Text style={[styles.primaryText, { color: t.onAccent }]}>
              {voice.status === 'error' ? 'Try again' : 'Download voice'}
            </Text>
          </Pressable>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: FIT_ME_SPACE.lg, paddingTop: FIT_ME_SPACE.xs, paddingBottom: FIT_ME_SPACE.lg, gap: FIT_ME_SPACE.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: FIT_ME_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  title: { fontFamily: Font.semibold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: Font.regular, fontSize: 13.5, lineHeight: 19 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  primary: {
    height: 52,
    borderRadius: FIT_ME_RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: FIT_ME_SPACE.xs,
  },
  primaryText: { fontFamily: Font.semibold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.85 },
});
