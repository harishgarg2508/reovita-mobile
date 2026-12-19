import { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tapSelection } from '@shared/lib';
import { Font, useResolvedScheme } from '@shared/ui/theme';
import { TRACKER_TOKENS, type TrackerTokens } from '@shared/ui/theme/tracker-tokens';

// The bottom drawer for "Another option": the fridge (today's scan, or a new one) or a suggestion from the AI.
export function AlternativeSheet({
  visible,
  slot,
  fridgeIngredients,
  onClose,
  onUseFridge,
  onScanFridge,
  onSuggest,
}: {
  visible: boolean;
  slot: string | null;
  fridgeIngredients: string[] | null;
  onClose: () => void;
  onUseFridge: () => void;
  onScanFridge: () => void;
  onSuggest: () => void;
}) {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const insets = useSafeAreaInsets();
  const hasFridge = !!fridgeIngredients && fridgeIngredients.length > 0;

  const choose = (action: () => void) => {
    tapSelection();
    action();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 20) + 8 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title}>{slot ? `Another option for ${slot}` : 'Another option'}</Text>

          {hasFridge ? (
            <Option
              styles={styles}
              label="Make it from today's fridge scan"
              hint={fridgeIngredients!.slice(0, 4).join(', ')}
              onPress={() => choose(onUseFridge)}
            />
          ) : null}
          <Option
            styles={styles}
            label={hasFridge ? 'Scan my fridge again' : 'Scan my fridge'}
            hint="Take a photo of what you have"
            onPress={() => choose(onScanFridge)}
          />
          <Option styles={styles} label="Suggest me another" hint="A new meal for this time" onPress={() => choose(onSuggest)} />

          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onClose} style={styles.cancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Option({ styles, label, hint, onPress }: { styles: ReturnType<typeof makeStyles>; label: string; hint: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
      <View style={styles.optionText}>
        <Text style={styles.optionLabel}>{label}</Text>
        <Text style={styles.optionHint} numberOfLines={2}>{hint}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
    panel: { backgroundColor: t.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, gap: 10 },
    grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.border, marginBottom: 6 },
    title: { fontFamily: Font.bold, fontSize: 18, color: t.ink, marginBottom: 4 },
    option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: t.card },
    optionText: { flex: 1, gap: 2 },
    optionLabel: { fontFamily: Font.semibold, fontSize: 15, color: t.ink },
    optionHint: { fontFamily: Font.regular, fontSize: 12.5, lineHeight: 17, color: t.inkMuted },
    chevron: { fontFamily: Font.semibold, fontSize: 18, color: t.inkMuted },
    cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 4 },
    cancelText: { fontFamily: Font.semibold, fontSize: 15, color: t.accent },
    pressed: { opacity: 0.7 },
  });
}
