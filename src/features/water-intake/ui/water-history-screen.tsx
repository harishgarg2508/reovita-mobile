import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useWaterHistory } from '@entities/water-intake';
import { tapSelection } from '@shared/lib';
import { goBackOr, ScreenHeader } from '@shared/ui';
import { Font, usePalette } from '@shared/ui/theme';

import { WATER_CHUNKS, chunkSizes, waterGoalMl } from '../model/water-intake';

// One India day as a short label, e.g. "Fri, 18 Dec".
function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Past water days, newest first, one card for each day.
export function WaterHistoryScreen({ goalLitres }: { goalLitres?: number }) {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const history = useWaterHistory(60);
  const goal = goalLitres != null ? waterGoalMl(goalLitres) : 0;
  const chunkMl = goal > 0 ? chunkSizes(goal, WATER_CHUNKS)[0] : 0;

  return (
    <View style={[styles.page, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 12) }]}>
      <View style={styles.header}>
        <ScreenHeader
          onBack={() => {
            tapSelection();
            goBackOr(router, '/(app)/dietary-chart?water-intake=true' as Href);
          }}
          title="Water history"
        />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}>
        {history.isPending ? (
          <ActivityIndicator color={p.accent} />
        ) : (history.data ?? []).length === 0 ? (
          <Text style={[styles.body, { color: p.muted }]}>No past days yet.</Text>
        ) : (
          (history.data ?? []).map((item) => (
            <Pressable
              key={item.day}
              accessibilityRole="button"
              accessibilityLabel={`${dayLabel(item.day)}, ${item.taken_count} of ${item.total} taken`}
              onPress={() => {
                tapSelection();
                router.push(`/(app)/dietary-chart?water-intake=true&day=${item.day}` as Href);
              }}
              style={({ pressed }) => [styles.card, { backgroundColor: p.card, borderColor: p.border, opacity: pressed ? 0.85 : 1 }]}>
              <Text style={[styles.title, { color: p.text }]}>{dayLabel(item.day)}</Text>
              <Text style={[styles.body, { color: p.muted }]}>
                {item.taken_count}/{item.total} taken{chunkMl > 0 ? ` · ${item.taken_count * chunkMl} ml` : ''}
              </Text>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { paddingHorizontal: 22 },
  content: { paddingHorizontal: 22, paddingTop: 12, gap: 10 },
  card: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 4 },
  title: { fontFamily: Font.bold, fontSize: 16 },
  body: { fontFamily: Font.regular, fontSize: 13, lineHeight: 19 },
});
