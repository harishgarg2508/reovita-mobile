import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { goBackOr } from '@shared/ui';
import { usePalette } from '@shared/ui/theme';

// The top bar of the calorie tracker: a back button and the title. Back goes to the dashboard, with the history cleared.
export function TrackerHeader({ title, onBack, onSettings }: { title: string; onBack?: () => void; onSettings?: () => void }) {
  const p = usePalette();
  const router = useRouter();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack ?? (() => goBackOr(router, '/(app)/(tabs)/dashboard' as Href))}
        hitSlop={8}
        style={[styles.back, { borderColor: p.border, backgroundColor: p.card }]}>
        <Ionicons name="arrow-back" size={22} color={p.text} />
      </Pressable>
      <Text style={[styles.title, { color: p.text, flex: 1 }]}>{title}</Text>
      {onSettings ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Plan settings" onPress={onSettings} hitSlop={8} style={[styles.back, { borderColor: p.border, backgroundColor: p.card }]}>
          <Ionicons name="settings-outline" size={20} color={p.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
});
