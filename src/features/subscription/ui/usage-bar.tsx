import { StyleSheet, Text, View } from 'react-native';

import type { UsageCounter } from '@entities/subscription';
import { Type, usePalette } from '@shared/ui/theme';

// One counter: what the plan allows and how much of it is used. Shows the numbers, not only the bar, so the colour is not the only signal.
export function UsageBar({ label, counter }: { label: string; counter: UsageCounter }) {
  const p = usePalette();
  const share = counter.limit > 0 ? Math.min(1, counter.used / counter.limit) : 0;
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={[Type.small, { color: p.text }]}>{label}</Text>
        <Text style={[Type.small, { color: p.muted }]}>
          {counter.used} of {counter.limit} used
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: p.border }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: counter.limit, now: counter.used }}>
        <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: p.accent }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
