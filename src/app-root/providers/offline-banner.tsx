import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useIsOffline } from '@shared/lib/network-status';
import { Font, usePalette } from '@shared/ui/theme';

// The label shown at the top of every screen while the phone is offline. The screens still show the last data kept on the phone.
export function OfflineBanner() {
  const offline = useIsOffline();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  if (!offline) return null;
  return (
    <View accessibilityRole="alert" style={[styles.bar, { paddingTop: insets.top + 6, backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
      <Text style={[styles.text, { color: palette.muted }]}>Offline: Data may be stale</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingBottom: 6,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    fontFamily: Font.medium,
    fontSize: 13,
    textAlign: 'center',
  },
});
