import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import type { FoodScanView, MealScanResult } from '@entities/food-scan';
import { useMeasurements } from '@entities/measurement';
import { tapSelection } from '@shared/lib';
import { Font } from '@shared/ui/theme';

import type { TrackerTokens } from '@shared/ui/theme/tracker-tokens';

type RangeKey = '90d' | '6m' | '1y' | 'all';
const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: '90d', label: '90 days', days: 90 },
  { key: '6m', label: '6 months', days: 180 },
  { key: '1y', label: '1 year', days: 365 },
  { key: 'all', label: 'All time', days: null },
];

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TrackerProgress({
  tokens: t,
  loggedDayKeys,
  mealScans,
  onBack,
}: {
  tokens: TrackerTokens;
  streak?: number;
  loggedDayKeys: Set<string>;
  mealScans: FoodScanView<MealScanResult>[];
  onBack: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const weights = useMeasurements('weight_kg');
  const [rangeIndex, setRangeIndex] = useState(0);
  const [nowMs] = useState(() => Date.now());
  const styles = useMemo(() => makeStyles(t), [t]);

  const activeRange = RANGES[rangeIndex];
  const weightList = useMemo(() => weights.data ?? [], [weights.data]);
  const latestWeight = weightList[0]?.value ?? null;

  // Filter weight readings by selected timeframe and sort oldest -> newest for chart plotting.
  const chartWeights = useMemo(() => {
    const days = activeRange.days;
    const cutoff = days ? nowMs - days * 86_400_000 : 0;
    return [...weightList]
      .filter((w) => new Date(w.measured_at).getTime() >= cutoff)
      .sort((a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime());
  }, [weightList, activeRange.days, nowMs]);

  // Weekly calories & active days for the current Mon–Sun week.
  const weeklySummary = useMemo(() => {
    const now = new Date();
    const mondayOffset = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
    const weekSet = new Set<string>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      weekSet.add(toLocalDateKey(d.toISOString()));
    }
    let totalCal = 0;
    const activeDays = new Set<string>();
    for (const scan of mealScans) {
      const key = toLocalDateKey(scan.created_at);
      if (weekSet.has(key)) {
        totalCal += scan.result.total.calories;
        activeDays.add(key);
      }
    }
    for (const key of loggedDayKeys) {
      if (weekSet.has(key)) activeDays.add(key);
    }
    return { totalCal: Math.round(totalCal), daysCount: activeDays.size };
  }, [mealScans, loggedDayKeys]);

  // Weight polyline points (width 280, height 88).
  const weightPoints = useMemo(() => {
    if (chartWeights.length < 2) return null;
    const vals = chartWeights.map((w) => w.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    const W = 280;
    const H = 88;
    const padY = 10;
    const pts = chartWeights.map((w, idx) => {
      const x = (idx / (chartWeights.length - 1)) * (W - 16) + 8;
      const y = H - padY - ((w.value - min) / span) * (H - padY * 2);
      return { x, y };
    });
    return {
      polyline: pts.map((pt) => `${pt.x},${pt.y}`).join(' '),
      last: pts[pts.length - 1],
      min: Math.round(min * 10) / 10,
      max: Math.round(max * 10) / 10,
    };
  }, [chartWeights]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: insets.bottom + 110 },
      ]}
      showsVerticalScrollIndicator={false}>
      {/* App Header */}
      <View style={styles.appHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Today"
          hitSlop={8}
          onPress={() => {
            tapSelection();
            onBack();
          }}
          style={({ pressed }) => [styles.backTile, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" size={20} color={t.accent} />
        </Pressable>
        <Text style={styles.headerTitle}>Progress</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Intro */}
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>PERSONAL TRENDS</Text>
        <Text style={styles.pageTitle}>Progress</Text>
        <Text style={styles.pageSubtitle}>Review your recorded weight and nutrition over time.</Text>
      </View>

      {/* Latest Weight Mint Hero Card */}
      <View style={styles.mintCard}>
        <View style={styles.weightTopRow}>
          <View style={styles.weightCol}>
            <Text style={styles.eyebrow}>LATEST WEIGHT</Text>
            <Text style={styles.weightValue}>{latestWeight !== null ? `${latestWeight} kg` : 'Not logged'}</Text>
          </View>
          <View style={styles.scaleTile}>
            <Ionicons name="speedometer-outline" size={20} color={t.accent} />
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tapSelection();
            router.push('/(app)/measurements' as Href);
          }}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
          <Ionicons name="add" size={18} color={t.inkInverse} />
          <Text style={styles.primaryBtnText}>Log weight</Text>
        </Pressable>
      </View>

      {/* Weight Trend White Card */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Weight trend</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change weight trend range"
            onPress={() => {
              tapSelection();
              setRangeIndex((i) => (i + 1) % RANGES.length);
            }}
            style={styles.mintPill}>
            <Text style={styles.mintPillText}>{activeRange.label}</Text>
          </Pressable>
        </View>

        {weightPoints ? (
          <View style={styles.chartWrap}>
            <Svg width="100%" height={94} viewBox="0 0 280 88">
              <Line x1={0} y1={14} x2={280} y2={14} stroke={t.border} strokeWidth={1} strokeDasharray="4 4" />
              <Line x1={0} y1={44} x2={280} y2={44} stroke={t.border} strokeWidth={1} strokeDasharray="4 4" />
              <Line x1={0} y1={74} x2={280} y2={74} stroke={t.border} strokeWidth={1} strokeDasharray="4 4" />
              <Polyline fill="none" stroke={t.accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" points={weightPoints.polyline} />
              <Circle cx={weightPoints.last.x} cy={weightPoints.last.y} r={4.5} fill={t.accent} />
            </Svg>
            <View style={styles.chartAxisRow}>
              <Text style={styles.axisText}>Low {weightPoints.min} kg</Text>
              <Text style={styles.axisText}>{chartWeights.length} readings</Text>
              <Text style={styles.axisText}>High {weightPoints.max} kg</Text>
            </View>
          </View>
        ) : (
          <Text style={styles.emptyText}>Log at least two weight entries to see your trend line here.</Text>
        )}
      </View>

      {/* Nutrition Summary Card */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Nutrition</Text>
          <View style={styles.mintPill}>
            <Text style={styles.mintPillText}>This week</Text>
          </View>
        </View>

        <View style={styles.nutritionRow}>
          <Text style={styles.nutritionValue}>{weeklySummary.totalCal.toLocaleString()} kcal logged</Text>
          <Text style={styles.axisText}>
            {weeklySummary.daysCount} {weeklySummary.daysCount === 1 ? 'day' : 'days'} logged
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    page: {
      paddingHorizontal: 22,
      gap: 16,
    },
    appHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    backTile: {
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: t.mint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontFamily: Font.semibold,
      fontSize: 17,
      lineHeight: 23,
      color: t.ink,
    },
    headerSpacer: {
      width: 36,
    },
    intro: {
      gap: 5,
    },
    eyebrow: {
      fontFamily: Font.bold,
      fontSize: 11,
      lineHeight: 15,
      letterSpacing: 1,
      color: t.accent,
    },
    pageTitle: {
      fontFamily: Font.bold,
      fontSize: 31,
      lineHeight: 36,
      letterSpacing: -0.9,
      color: t.ink,
    },
    pageSubtitle: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 19,
      color: t.inkMuted,
    },
    mintCard: {
      backgroundColor: t.mint,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 16,
      gap: 12,
    },
    weightTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    weightCol: {
      flex: 1,
      gap: 3,
    },
    weightValue: {
      fontFamily: Font.bold,
      fontSize: 33,
      lineHeight: 38,
      letterSpacing: -0.9,
      color: t.ink,
    },
    scaleTile: {
      width: 46,
      height: 46,
      borderRadius: 14,
      backgroundColor: t.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtn: {
      height: 48,
      borderRadius: 15,
      backgroundColor: t.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primaryBtnText: {
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.inkInverse,
    },
    card: {
      backgroundColor: t.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 16,
      gap: 10,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      fontFamily: Font.bold,
      fontSize: 17,
      lineHeight: 22,
      color: t.ink,
    },
    mintPill: {
      backgroundColor: t.mintBadge,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    mintPillText: {
      fontFamily: Font.semibold,
      fontSize: 12,
      lineHeight: 16,
      color: t.accent,
    },
    chartWrap: {
      gap: 8,
      paddingTop: 4,
    },
    chartAxisRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    axisText: {
      fontFamily: Font.regular,
      fontSize: 12.5,
      lineHeight: 17,
      color: t.inkMuted,
    },
    emptyText: {
      fontFamily: Font.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: t.inkMuted,
      paddingVertical: 10,
    },
    nutritionRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 8,
    },
    nutritionValue: {
      fontFamily: Font.bold,
      fontSize: 21,
      lineHeight: 26,
      letterSpacing: -0.4,
      color: t.accent,
    },
    pressed: {
      opacity: 0.78,
    },
  });
}
