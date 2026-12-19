import { useMemo, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Font, usePalette, type Palette } from '@shared/ui/theme';

// One line, always: left control, title, right control. Side slots have a fixed width so the title sits between them
// and wraps or stacks nothing. Use this for every screen header instead of building a new row.
export function ScreenHeader({
  left,
  onBack,
  title,
  right,
  background,
  paddingTop,
  style,
}: {
  left?: ReactNode;
  /** Draws the standard back tile (soft green square with a chevron). Use instead of `left` for back buttons. */
  onBack?: () => void;
  title: string;
  right?: ReactNode;
  background?: string;
  paddingTop?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  return (
    <View style={[styles.row, background ? { backgroundColor: background } : null, paddingTop !== undefined ? { paddingTop } : null, style]}>
      <View style={styles.side}>
        {left ?? (onBack ? <BackTile onPress={onBack} /> : null)}
      </View>
      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.title}>
        {title}
      </Text>
      <View style={[styles.side, styles.sideEnd]}>{right}</View>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      flexWrap: 'nowrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      minHeight: 52,
    },
    side: { minWidth: 44, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
    sideEnd: { justifyContent: 'flex-end' },
    title: {
      flex: 1,
      minWidth: 0,
      textAlign: 'left',
      fontFamily: Font.semibold,
      fontSize: 22,
      color: p.textStrong,
    },
  });
}

function BackTile({ onPress }: { onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={onPress} style={[backTileStyles.tile, { backgroundColor: p.accentSoft }]}>
      <Ionicons name="chevron-back" size={20} color={p.accent} />
    </Pressable>
  );
}

const backTileStyles = StyleSheet.create({
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
