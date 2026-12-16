import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Font, usePalette, type Palette } from '@shared/ui/theme';

import { ModelDownloadsSheet } from './model-downloads-sheet';

// A full screen for the on-device models. It is a page, not a sheet, so download progress updates while it is open
// and keeps going when the person leaves it.
export function ManageModelsScreen() {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 6, paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={10}
          onPress={() => goBackOr(router, '/(app)/(tabs)/settings' as Href)}
          style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={p.text} />
        </Pressable>
        <Text style={[styles.title, { color: p.textStrong }]}>AI models</Text>
        <View style={styles.iconBtn} />
      </View>
      <Text style={[styles.intro, { color: p.muted }]}>
        Models are stored on this phone. Your health records are not uploaded when you download one. Downloads keep going when you leave this screen.
      </Text>
      <View style={styles.list}>
        <ModelDownloadsSheet />
      </View>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, paddingHorizontal: 20, gap: 12 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: Font.semibold, fontSize: 20 },
    intro: { fontFamily: Font.regular, fontSize: 14, lineHeight: 20 },
    list: { flex: 1 },
  });
}
