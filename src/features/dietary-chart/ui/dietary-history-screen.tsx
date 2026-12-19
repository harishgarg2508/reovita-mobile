import { useRouter, type Href } from "expo-router";
import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useDietaryHistory,
  type DietaryChartHistoryItem,
} from "@entities/dietary-chart";
import { tapSelection } from "@shared/lib";
import { goBackOr, ScreenHeader } from "@shared/ui";
import { Font, useResolvedScheme } from "@shared/ui/theme";
import {
  TRACKER_TOKENS,
  type TrackerTokens,
} from "@shared/ui/theme/tracker-tokens";

import { formatChartDay, todayIndiaKey } from "../model/chart-day";

const GOAL_LABEL: Record<string, string> = {
  stay_healthy: "Stay healthy",
  build_muscle: "Build muscle",
  lose_weight: "Lose weight",
};

// Every diet chart the person has made, one a day, newest first. Tapping a day opens that day's chart.
export function DietaryHistoryScreen() {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const history = useDietaryHistory();
  const todayKey = todayIndiaKey();

  // Split by the day each chart is for: today, upcoming (later days, nearest first) and past (latest first).
  const sections = useMemo(() => {
    const items = history.data ?? [];
    const today = items.filter((item) => item.day === todayKey);
    const upcoming = items
      .filter((item) => item.day > todayKey)
      .sort((a, b) => (a.day < b.day ? -1 : 1));
    const past = items
      .filter((item) => item.day < todayKey)
      .sort((a, b) => (a.day < b.day ? 1 : -1));
    return [
      { key: "today", title: "Today", items: today },
      { key: "upcoming", title: "Upcoming", items: upcoming },
      { key: "past", title: "Past", items: past },
    ].filter((section) => section.items.length > 0);
  }, [history.data, todayKey]);

  const open = (item: DietaryChartHistoryItem) => {
    tapSelection();
    router.push({
      pathname: "/(app)/dietary-chart",
      params: { day: item.day },
    } as unknown as Href);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[styles.page, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
        <ScreenHeader
          style={styles.appHeader}
          onBack={() => {
            tapSelection();
            goBackOr(router, "/(app)/dietary-chart" as Href);
          }}
          title="Diet chart history"
        />
      </View>
      <ScrollView
        style={{ flex: 1, backgroundColor: t.bg }}
        contentContainerStyle={[
          styles.page,
          { paddingTop: 8, paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <Text style={styles.pageTitle}>Diet charts</Text>
          <Text style={styles.pageSubtitle}>
            One chart is kept for each day it was made.
          </Text>
        </View>

        {history.isPending ? <ActivityIndicator color={t.accent} /> : null}

        {history.data && history.data.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No charts yet</Text>
            <Text style={styles.emptyBody}>
              Make today&apos;s chart and it will be kept here.
            </Text>
          </View>
        ) : null}

        {history.data && history.data.length > 0
          ? sections.map((section) => (
              <View key={section.key} style={styles.section}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <View style={styles.cards}>
                  {section.items.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open the chart for ${item.day === todayKey ? "today" : formatChartDay(item.day)}`}
                      onPress={() => open(item)}
                      style={({ pressed }) => [
                        styles.historyCard,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle}>
                          Diet chart · {GOAL_LABEL[item.goal] ?? item.goal}
                        </Text>
                        <Text style={styles.rowValue}>
                          {item.calories_min != null &&
                          item.calories_max != null
                            ? `${item.calories_min.toLocaleString()}–${item.calories_max.toLocaleString()} kcal`
                            : "Chart saved"}
                        </Text>
                      </View>
                      <Text style={styles.rowDate}>
                        {item.day === todayKey
                          ? "Today"
                          : formatChartDay(item.day)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))
          : null}
      </ScrollView>
    </View>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    page: { paddingHorizontal: 22, gap: 16 },
    appHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    intro: { gap: 4 },
    pageTitle: {
      fontFamily: Font.bold,
      fontSize: 28,
      lineHeight: 33,
      letterSpacing: -0.8,
      color: t.ink,
    },
    pageSubtitle: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 19,
      color: t.inkMuted,
    },
    emptyCard: {
      backgroundColor: t.card,
      borderRadius: 20,
      padding: 16,
      gap: 8,
    },
    emptyTitle: { fontFamily: Font.bold, fontSize: 17, color: t.ink },
    emptyBody: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 19,
      color: t.inkMuted,
    },
    card: { backgroundColor: t.card, borderRadius: 20, overflow: "hidden" },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      minHeight: 56,
    },
    cards: { gap: 10 },
    section: { gap: 10 },
    sectionTitle: { fontFamily: Font.semibold, fontSize: 16, color: t.ink },
    historyCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      padding: 16,
      minHeight: 64,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.card,
    },
    rowDate: { fontFamily: Font.regular, fontSize: 13, color: t.inkMuted },
    rowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
    },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { fontFamily: Font.semibold, fontSize: 15, color: t.ink },
    rowValue: {
      fontFamily: Font.regular,
      fontSize: 13,
      lineHeight: 18,
      color: t.inkMuted,
    },
    chevron: { fontFamily: Font.semibold, fontSize: 18, color: t.inkMuted },
    pressed: { opacity: 0.7 },
  });
}
