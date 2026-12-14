import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Polyline, Rect } from 'react-native-svg';

import type { FoodScanView, MealScanResult } from '@entities/food-scan';
import { useMeasurements } from '@entities/measurement';
import { tapSelection } from '@shared/lib';
import { Font } from '@shared/ui/theme';

import type { TrackerTokens } from './tracker.tokens';

type RangeKey = '90d' | '6m' | '1y' | 'all';
const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: '90d', label: '90 Days', days: 90 },
  { key: '6m', label: '6 Months', days: 180 },
  { key: '1y', label: '1 Year', days: 365 },
  { key: 'all', label: 'All time', days: null },
];

const WEEK_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TrackerProgress({
  tokens: t,
  mealScans,
  goalLabel,
}: {
  tokens: TrackerTokens;
  goalLabel: string | null;
  mealScans: FoodScanView<MealScanResult>[];
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const weights = useMeasurements('weight_kg');
  const [range, setRange] = useState<RangeKey>('90d');
  const [nowMs] = useState(() => Date.now());
  const styles = useMemo(() => makeStyles(t), [t]);

  const weightList = useMemo(() => weights.data ?? [], [weights.data]);
  const latestWeight = weightList[0]?.value ?? null;

  // Filter weight readings by selected timeframe and sort oldest -> newest for chart plotting.
  const chartWeights = useMemo(() => {
    const days = RANGES.find((r) => r.key === range)?.days ?? null;
    const cutoff = days ? nowMs - days * 86_400_000 : 0;
    return [...weightList]
      .filter((w) => new Date(w.measured_at).getTime() >= cutoff)
      .sort((a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime());
  }, [weightList, range, nowMs]);

  // Current week Mon–Sun keys for the weekly nutrition bar chart.
  const weekDays = useMemo(() => {
    const now = new Date();
    const mondayOffset = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { letter: WEEK_LETTERS[i], key };
    });
  }, []);

  // Daily calories & macros for the current Mon–Sun week from meal scans.
  const weeklyNutrition = useMemo(() => {
    const byKey = new Map<string, { calories: number; protein: number; carbs: number; fat: number }>();
    for (const scan of mealScans) {
      const key = toLocalDateKey(scan.created_at);
      const cur = byKey.get(key) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
      cur.calories += scan.result.total.calories;
      cur.protein += scan.result.total.protein_g * 4;
      cur.carbs += scan.result.total.carbs_g * 4;
      cur.fat += scan.result.total.fat_g * 9;
      byKey.set(key, cur);
    }
    const bars = weekDays.map((wd) => {
      const entry = byKey.get(wd.key) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
      return { ...wd, ...entry };
    });
    const totalCal = Math.round(bars.reduce((sum, b) => sum + b.calories, 0));
    const activeDays = bars.filter((b) => b.calories > 0).length;
    const dailyAvg = activeDays > 0 ? Math.round(totalCal / activeDays) : 0;
    const maxCal = Math.max(1, ...bars.map((b) => b.calories));
    return { bars, totalCal, dailyAvg, maxCal };
  }, [mealScans, weekDays]);

  // Weight polyline points (width 280, height 100).
  const weightPoints = useMemo(() => {
    if (chartWeights.length < 2) return null;
    const vals = chartWeights.map((w) => w.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    const W = 280;
    const H = 96;
    const padY = 12;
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
      contentContainerStyle={[styles.page, { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: insets.bottom + 110 }]}
      showsVerticalScrollIndicator={false}>
      <Text style={styles.screenTitle}>Progress</Text>

      <View style={styles.topRow}>
        <View style={[styles.card, styles.fullCard]}>
          <Text style={styles.cardMuted}>My Weight</Text>
          <View style={styles.weightRow}>
            <Text style={styles.bigNumber}>{latestWeight !== null ? `${latestWeight} kg` : 'Not logged'}</Text>
            {goalLabel ? (
              <View style={styles.goalBlock}>
                <Text style={styles.goalLabel}>Goal</Text>
                <Text style={styles.goalValue}>{goalLabel}</Text>
              </View>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tapSelection();
              router.push('/(app)/measurements' as Href);
            }}
            style={({ pressed }) => [styles.darkPillBtn, pressed && styles.pressed]}>
            <Text style={styles.darkPillText}>Log weight</Text>
            <Ionicons name="arrow-forward" size={14} color={t.inkInverse} />
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Goal Progress</Text>
          <Text style={styles.cardMuted}>{chartWeights.length} readings</Text>
        </View>

        <View style={styles.segmentRow}>
          {RANGES.map((r) => {
            const active = r.key === range;
            return (
              <Pressable
                key={r.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  tapSelection();
                  setRange(r.key);
                }}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}>
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {weightPoints ? (
          <View style={styles.chartWrap}>
            <Svg width="100%" height={106} viewBox="0 0 280 96">
              <Polyline fill="none" stroke={t.ink} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" points={weightPoints.polyline} />
              <Circle cx={weightPoints.last.x} cy={weightPoints.last.y} r={4.5} fill={t.ink} />
            </Svg>
            <View style={styles.chartAxisRow}>
              <Text style={styles.cardMuted}>Low {weightPoints.min} kg</Text>
              <Text style={styles.cardMuted}>High {weightPoints.max} kg</Text>
            </View>
          </View>
        ) : (
          <Text style={styles.emptyText}>Log at least two weight entries to see your trend line here.</Text>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Nutritions</Text>
          <Text style={styles.cardMuted}>This week</Text>
        </View>

        <View style={styles.nutritionStatsRow}>
          <View>
            <Text style={styles.statValue}>{weeklyNutrition.totalCal.toLocaleString()}</Text>
            <Text style={styles.cardMuted}>Total calories</Text>
          </View>
          <View style={styles.statRight}>
            <Text style={styles.statValue}>{weeklyNutrition.dailyAvg.toLocaleString()}</Text>
            <Text style={styles.cardMuted}>Daily avg.</Text>
          </View>
        </View>

        <View style={styles.barChartWrap}>
          {weeklyNutrition.bars.map((bar, idx) => {
            const totalH = Math.max(4, Math.round((bar.calories / weeklyNutrition.maxCal) * 76));
            const macroSum = Math.max(1, bar.protein + bar.carbs + bar.fat);
            const pH = Math.round((bar.protein / macroSum) * totalH);
            const cH = Math.round((bar.carbs / macroSum) * totalH);
            const fH = Math.max(0, totalH - pH - cH);
            return (
              <View key={`${bar.key}-${idx}`} style={styles.barCol}>
                <View style={styles.barTrack}>
                  {bar.calories > 0 ? (
                    <Svg width={14} height={76}>
                      <Rect x={0} y={76 - totalH} width={14} height={fH} rx={3} fill={t.fat} />
                      <Rect x={0} y={76 - pH - cH} width={14} height={cH} rx={3} fill={t.carbs} />
                      <Rect x={0} y={76 - pH} width={14} height={pH} rx={3} fill={t.protein} />
                    </Svg>
                  ) : (
                    <View style={styles.barEmpty} />
                  )}
                </View>
                <Text style={styles.weekDotLetter}>{bar.letter}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    page: {
      paddingHorizontal: 18,
      gap: 14,
    },
    screenTitle: {
      fontFamily: Font.bold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.6,
      color: t.ink,
    },
    topRow: {
      flexDirection: 'row',
      gap: 12,
    },
    card: {
      backgroundColor: t.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: t.border,
      padding: 16,
      gap: 10,
      shadowColor: t.shadow,
      shadowOpacity: 0.04,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    weightRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
    },
    goalBlock: {
      alignItems: 'flex-end',
    },
    goalLabel: {
      fontFamily: Font.regular,
      fontSize: 12.5,
      lineHeight: 16,
      color: t.inkMuted,
    },
    goalValue: {
      fontFamily: Font.semibold,
      fontSize: 14,
      lineHeight: 18,
      color: t.ink,
    },
    fullCard: {
      flex: 1,
      justifyContent: 'space-between',
    },
    cardMuted: {
      fontFamily: Font.regular,
      fontSize: 12.5,
      lineHeight: 17,
      color: t.inkMuted,
    },
    bigNumber: {
      fontFamily: Font.bold,
      fontSize: 22,
      lineHeight: 28,
      letterSpacing: -0.4,
      color: t.ink,
    },
    darkPillBtn: {
      height: 36,
      borderRadius: 18,
      backgroundColor: t.ink,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
      marginTop: 4,
    },
    darkPillText: {
      fontFamily: Font.semibold,
      fontSize: 12.5,
      lineHeight: 16,
      color: t.inkInverse,
    },
    weekDotLetter: {
      fontFamily: Font.medium,
      fontSize: 11,
      lineHeight: 14,
      color: t.inkMuted,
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
    segmentRow: {
      flexDirection: 'row',
      backgroundColor: t.surfaceSoft,
      borderRadius: 14,
      padding: 3,
      gap: 2,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 6,
      borderRadius: 11,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: t.card,
    },
    segmentText: {
      fontFamily: Font.medium,
      fontSize: 12,
      lineHeight: 16,
      color: t.inkMuted,
    },
    segmentTextActive: {
      fontFamily: Font.semibold,
      color: t.ink,
    },
    chartWrap: {
      gap: 6,
      paddingTop: 4,
    },
    chartAxisRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    emptyText: {
      fontFamily: Font.regular,
      fontSize: 13.5,
      lineHeight: 20,
      color: t.inkMuted,
      paddingVertical: 12,
    },
    nutritionStatsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
    },
    statRight: {
      alignItems: 'flex-end',
    },
    statValue: {
      fontFamily: Font.bold,
      fontSize: 22,
      lineHeight: 27,
      letterSpacing: -0.4,
      color: t.ink,
    },
    barChartWrap: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      paddingTop: 8,
      paddingHorizontal: 6,
    },
    barCol: {
      alignItems: 'center',
      gap: 6,
    },
    barTrack: {
      height: 76,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    barEmpty: {
      width: 14,
      height: 6,
      borderRadius: 3,
      backgroundColor: t.surfaceSoft,
    },
    pressed: {
      opacity: 0.78,
    },
  });
}
