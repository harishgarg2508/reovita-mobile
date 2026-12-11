import { Pressable, StyleSheet, View } from 'react-native';

import { FIT_ME_TOKENS } from './fit-me.tokens';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

// The on/off switch of Fit me. Drawn with plain views, so the colour is the same in the browser and on the phone
// (the built-in switch does not take the track colour in the browser and shows the system teal instead).
export function PinkSwitch({
  value,
  onValueChange,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel: string;
}) {
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      style={[styles.track, value ? { backgroundColor: t.accent } : { backgroundColor: t.surfaceCount, borderWidth: 1, borderColor: t.inkMuted }]}>
      <View style={[styles.knob, value ? styles.knobOn : styles.knobOff]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 52, height: 30, borderRadius: 15, justifyContent: 'center', padding: 3 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
  knobOff: { alignSelf: 'flex-start' },
});
