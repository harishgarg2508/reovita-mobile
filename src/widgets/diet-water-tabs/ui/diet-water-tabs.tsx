import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { DietaryChartScreen, useRedesignTodaysChart } from '@features/dietary-chart';
import { FoodSuggestionDrawer } from '@features/profile-guidance-popup';
import { PremiumGate } from '@features/subscription';
import { WaterIntakeScreen } from '@features/water-intake';
import { tapSelection } from '@shared/lib';
import { goBackOr, ScreenHeader } from '@shared/ui';
import { Font, usePalette } from '@shared/ui/theme';

type TabKey = 'diet' | 'water';

// The foods drawer, wired to redesign today's plan with the same request the diet chart uses.
function DietFoods() {
  const redesign = useRedesignTodaysChart();
  return <FoodSuggestionDrawer onRedesign={redesign.redesign} redesigning={redesign.working} redesignFailed={redesign.failed} canRedesign={redesign.ready} />;
}

const TABS: { key: TabKey; label: string }[] = [
  { key: 'diet', label: 'Diet plan' },
  { key: 'water', label: 'Water intake' },
];

// One screen with two tabs: the diet plan and water intake. Each tab keeps its own content.
export function DietWaterTabs({ initialTab, initialDay }: { initialTab: TabKey; initialDay?: string }) {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>(initialTab);
  const params = useLocalSearchParams<{ day?: string }>();

  return (
    <View style={[styles.page, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 12) }]}>
      <View style={styles.header}>
        <ScreenHeader
          onBack={() => {
            tapSelection();
            goBackOr(router, '/(app)/calorie-tracker' as Href);
          }}
          title={tab === 'diet' ? 'Diet chart' : 'Water intake'}
          right={tab === 'diet' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tab === 'diet' ? 'Show diet chart history' : 'Show water history'}
              hitSlop={8}
              onPress={() => {
                tapSelection();
                router.push('/(app)/dietary-history' as Href);
              }}
              style={({ pressed }) => [styles.historyIcon, { backgroundColor: p.accentSoft, opacity: pressed ? 0.85 : 1 }]}>
              <Ionicons name="time-outline" size={22} color={p.text} />
            </Pressable>
          ) : undefined}
        />
      </View>
      <View style={[styles.tabs, { backgroundColor: p.surface, borderColor: p.border }]} accessibilityRole="tablist">
        {TABS.map((item) => {
          const selected = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={item.label}
              onPress={() => {
                // Tapping the tab that is already open changes nothing, so a double tap does not flip the query.
                if (selected) return;
                tapSelection();
                setTab(item.key);
                // The water tab adds ?water-intake=true; the diet tab leaves the query without it.
                router.setParams({ 'water-intake': item.key === 'water' ? 'true' : undefined, ...(params.day ? { day: params.day } : {}) });
              }}
              style={({ pressed }) => [styles.tab, { backgroundColor: selected ? p.accentSoft : 'transparent', opacity: pressed ? 0.85 : 1 }]}>
              <Text style={[styles.tabText, { color: selected ? p.text : p.muted }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.body}>
        {tab === 'diet' ? (
          <PremiumGate feature="dietary_guidance">
            <DietaryChartScreen initialDay={initialDay} showHeader={false} />
            <DietFoods />
          </PremiumGate>
        ) : (
          <WaterIntakeScreen showHeader={false} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  historyIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 22 },
  tabs: { flexDirection: 'row', marginHorizontal: 22, marginBottom: 8, borderRadius: 14, borderWidth: 1, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: Font.semibold, fontSize: 14 },
  body: { flex: 1 },
});
