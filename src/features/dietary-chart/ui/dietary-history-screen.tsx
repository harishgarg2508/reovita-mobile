import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDietaryHistory, type DietaryChartHistoryItem } from '@entities/dietary-chart';
import { tapSelection } from '@shared/lib';
import { goBackOr, ScreenHeader } from '@shared/ui';
import { Font, useResolvedScheme } from '@shared/ui/theme';
import { TRACKER_TOKENS, type TrackerTokens } from '@shared/ui/theme/tracker-tokens';

import { formatChartDay, todayIndiaKey } from '../model/chart-day';

const GOAL_LABEL: Record<string, string> = { stay_healthy: 'Stay healthy', build_muscle: 'Build muscle', lose_weight: 'Lose weight' };

// Every diet chart the person has made, one a day, newest first. Tapping a day opens that day's chart.
export function DietaryHistoryScreen() {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const history = useDietaryHistory();
  const todayKey = todayIndiaKey();

  const open = (item: DietaryChartHistoryItem) => {
    tapSelection();
    router.push({ pathname: '/(app)/dietary-chart', params: { day: item.day } } as unknown as Href);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[styles.page, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
        <ScreenHeader
          style={styles.appHeader}
          onBack={() => {
            tapSelection();
            goBackOr(router, '/(app)/dietary-chart' as Href);
          }}
          title="Diet chart history"
        />
      </View>
      <ScrollView
        style={{ flex: 1, backgroundColor: t.bg }}
        contentContainerStyle={[styles.page, { paddingTop: 8, paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={styles.pageTitle}>Previous charts</Text>
          <Text style={styles.pageSubtitle}>One chart is kept for each day it was made.</Text>
        </View>

        {history.isPending ? <ActivityIndicator color={t.accent} /> : null}

        {history.data && history.data.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No charts yet</Text>
            <Text style={styles.emptyBody}>Make today&apos;s chart and it will be kept here.</Text>
          </View>
        ) : null}

        {history.data && history.data.length > 0 ? (
          <View style={styles.card}>
            {history.data.map((item, index) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`Open the chart for ${item.day === todayKey ? 'today' : formatChartDay(item.day)}`}
                onPress={() => open(item)}
                style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, pressed && styles.pressed]}>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{item.day === todayKey ? 'Today' : formatChartDay(item.day)}</Text>
                  <Text style={styles.rowValue}>
                    {item.calories_min != null && item.calories_max != null
                      ? `${item.calories_min.toLocaleString()}–${item.calories_max.toLocaleString()} kcal`
                      : 'Chart saved'}
                    {' · '}
                    {GOAL_LABEL[item.goal] ?? item.goal}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    page: { paddingHorizontal: 22, gap: 16 },
    appHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    intro: { gap: 4 },
    pageTitle: { fontFamily: Font.bold, fontSize: 28, lineHeight: 33, letterSpacing: -0.8, color: t.ink },
    pageSubtitle: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19, color: t.inkMuted },
    emptyCard: { backgroundColor: t.card, borderRadius: 20, padding: 16, gap: 8 },
    emptyTitle: { fontFamily: Font.bold, fontSize: 17, color: t.ink },
    emptyBody: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19, color: t.inkMuted },
    card: { backgroundColor: t.card, borderRadius: 20, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 56 },
    rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { fontFamily: Font.semibold, fontSize: 15, color: t.ink },
    rowValue: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    chevron: { fontFamily: Font.semibold, fontSize: 18, color: t.inkMuted },
    pressed: { opacity: 0.7 },
  });
}
