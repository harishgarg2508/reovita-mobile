import { useEffect, useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import type { DietaryChartData } from '@entities/dietary-chart';
import { tapSelection } from '@shared/lib';
import { Font, useResolvedScheme } from '@shared/ui/theme';

import { TRACKER_TOKENS, type TrackerTokens } from '@shared/ui/theme/tracker-tokens';

import { useFoodScans } from '@entities/food-scan';
import { useRouter, type Href } from 'expo-router';

import { dayOfTimestamp, todayIndiaKey } from '../model/chart-day';
import { useDietaryAlternative } from '../model/use-dietary-alternative';
import { AlternativeSheet } from './alternative-sheet';
import { Disclaimer } from '@shared/ui/disclaimer';

type GuideTab = 'eat_more' | 'limit' | 'habits' | 'improve';

const GUIDE_TABS: { key: GuideTab; label: string }[] = [
  { key: 'eat_more', label: 'Eat more' },
  { key: 'limit', label: 'Limit' },
  { key: 'habits', label: 'Habits' },
  { key: 'improve', label: 'Improve' },
];

// A soft highlight that beats while another option is being found, and stops when it is ready.
function PulseHighlight({ color }: { color: string }) {
  const [pulse] = useState(() => new Animated.Value(0.15));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.15, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, borderRadius: 14, opacity: pulse }]} />;
}

// A YouTube search for the meal's foods, so the person can find a recipe video. Only food names go in the link.
function recipeVideoUrl(items: { food: string }[]): string {
  const query = [...items.slice(0, 3).map((item) => item.food), 'recipe'].filter(Boolean).join(' ');
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

// Personalized dietary chart laid out in the app's editorial system:
// one mint summary/targets hero, a ruled meal timeline, and a tabbed guidance section (no stacked cards).
export function DietChartSection({ chart, chartId, dayLabel, canChange }: { chart: DietaryChartData; chartId: string; dayLabel?: string; canChange: boolean }) {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const alternative = useDietaryAlternative(chartId);
  const router = useRouter();
  const [sheetSlot, setSheetSlot] = useState<string | null>(null);
  // Today's fridge scan, if there is one: its ingredients make the meal for the slot.
  const fridgeScans = useFoodScans('fridge', 5);
  const todayFridge = canChange ? (fridgeScans.data ?? []).find((scan) => dayOfTimestamp(scan.created_at) === todayIndiaKey()) : undefined;
  const fridgeIngredients = todayFridge
    ? ((todayFridge.result as { ingredients?: { name: string }[] }).ingredients ?? []).map((item) => item.name)
    : null;

  const availableTabs = GUIDE_TABS.filter((tab) => (chart[tab.key]?.length ?? 0) > 0);
  const [activeTab, setActiveTab] = useState<GuideTab>(availableTabs[0]?.key ?? 'eat_more');
  const currentTab = availableTabs.some((tab) => tab.key === activeTab) ? activeTab : availableTabs[0]?.key;
  const activeItems = currentTab ? (chart[currentTab] ?? []) : [];

  const targets = chart.targets;
  const mealPlan = chart.meal_plan ?? [];

  return (
    <View style={styles.wrap}>
      {/* Hero overview + targets in one unified mint block */}
      {(chart.summary || chart.bmi != null || targets) ? (
        <View style={styles.hero}>
          <View style={styles.heroHead}>
            <Text style={styles.heroTitle}>{dayLabel ? `Diet chart · ${dayLabel}` : 'Your diet chart'}</Text>
          </View>

          {chart.bmi != null ? (
            <Text style={styles.rangeText}>BMI {chart.bmi}{chart.bmi_label ? `, ${chart.bmi_label.toLowerCase()}` : ''}</Text>
          ) : null}

          {targets ? (
            <View style={styles.targetsStrip}>
              <View style={styles.targetCol}>
                <Text style={styles.targetVal}>
                  {targets.calories_min.toLocaleString()}–{targets.calories_max.toLocaleString()}
                </Text>
                <Text style={styles.targetLbl}>kcal / day</Text>
              </View>
              <View style={styles.targetDivider} />
              <View style={styles.targetCol}>
                <Text style={styles.targetVal}>
                  {targets.protein_g_min}–{targets.protein_g_max} g
                </Text>
                <Text style={styles.targetLbl}>protein</Text>
              </View>
              <View style={styles.targetDivider} />
              <View style={styles.targetCol}>
                <Text style={styles.targetVal}>
                  {targets.water_litres_min}–{targets.water_litres_max} L
                </Text>
                <Text style={styles.targetLbl}>water</Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Weekly focus: editorial left-accented callout */}
      {chart.weekly_tip ? (
        <View style={styles.tipCallout}>
          <Text style={styles.tipLabel}>This week&apos;s focus</Text>
          <Text style={styles.tipBody}>{capitalizeFirst(chart.weekly_tip)}</Text>
        </View>
      ) : null}

      {/* Daily meal plan: clean ruled schedule */}
      {mealPlan.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>Daily meal plan</Text>
          <View style={styles.ruledList}>
            {mealPlan.map((slot, idx) => (
              <View key={`${slot.slot}-${idx}`} style={[styles.slotRow, idx === mealPlan.length - 1 && styles.lastRow]}>
                {alternative.working && alternative.activeSlot === slot.slot ? <PulseHighlight color={t.mint} /> : null}
                <View style={styles.slotHeader}>
                  <Text style={styles.slotTitle}>{slot.slot}</Text>
                  {slot.time ? <Text style={styles.slotTime}>{slot.time}</Text> : null}
                </View>
                <View style={styles.itemsCol}>
                  {slot.items.map((item, itemIdx) => (
                    <View key={`${item.food}-${itemIdx}`} style={styles.itemRow}>
                      <Text style={styles.itemFood}>{capitalizeFirst(item.food)}</Text>
                      {item.portion ? <Text style={styles.itemPortion}>{item.portion}</Text> : null}
                    </View>
                  ))}
                </View>
                {slot.note ? <Text style={styles.slotNote}>{capitalizeFirst(slot.note)}</Text> : null}
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Watch a recipe for ${slot.slot} on YouTube`}
                  onPress={() => {
                    tapSelection();
                    void Linking.openURL(recipeVideoUrl(slot.items)).catch(() => undefined);
                  }}
                  style={({ pressed }) => [styles.altAction, pressed && styles.pressed]}>
                  <View style={styles.youtubeRow}>
                    <Ionicons name="logo-youtube" size={22} color="#FF0000" />
                    <Text style={styles.youtubeText}>Watch on YouTube</Text>
                  </View>
                </Pressable>
                {chart.alternatives?.[slot.slot] ? (
                  <View style={styles.altBlock}>
                    <Text style={styles.altTitle}>Another option</Text>
                    {chart.alternatives[slot.slot].items.map((item, itemIdx) => (
                      <View key={`alt-${item.food}-${itemIdx}`} style={styles.itemRow}>
                        <Text style={styles.itemFood}>{capitalizeFirst(item.food)}</Text>
                        {item.portion ? <Text style={styles.itemPortion}>{item.portion}</Text> : null}
                      </View>
                    ))}
                    {chart.alternatives[slot.slot].note ? (
                      <Text style={styles.slotNote}>{capitalizeFirst(chart.alternatives[slot.slot].note)}</Text>
                    ) : null}
                    {(chart.alternatives[slot.slot].previous ?? []).map((old, oldIdx) => (
                      <Text key={`prev-${oldIdx}`} style={styles.slotNote}>
                        Earlier: {old.items.map((item) => capitalizeFirst(item.food)).join(', ')}
                      </Text>
                    ))}
                  </View>
                ) : null}
                {canChange ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${chart.alternatives?.[slot.slot] ? 'Try a different option' : 'Another option'} for ${slot.slot}`}
                    onPress={() => {
                      tapSelection();
                      setSheetSlot(slot.slot);
                    }}
                    style={({ pressed }) => [styles.altAction, pressed && styles.pressed]}>
                    <Text style={styles.altActionText}>
                      {alternative.working && alternative.activeSlot === slot.slot
                        ? 'Finding another option'
                        : chart.alternatives?.[slot.slot]
                          ? 'Try a different option'
                          : 'Another option'}
                    </Text>
                  </Pressable>
                ) : null}
                {alternative.failure && alternative.activeSlot === slot.slot ? (
                  <Text style={styles.altError}>{ALTERNATIVE_FAILURES[alternative.failure] ?? ALTERNATIVE_FAILURES.default}</Text>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Guidance: tabbed segmented control + ruled list */}
      {availableTabs.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>Nutrition guidance</Text>
          <View style={styles.tabBar}>
            {availableTabs.map((tab) => {
              const active = tab.key === currentTab;
              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    tapSelection();
                    setActiveTab(tab.key);
                  }}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}>
                  <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.ruledList}>
            {activeItems.map((line, i) => (
              <View key={`${currentTab}-${i}`} style={[styles.guideRow, i === activeItems.length - 1 && styles.lastRow]}>
                <Text style={styles.guideNum}>{String(i + 1).padStart(2, '0')}</Text>
                <Text style={styles.guideText}>{capitalizeFirst(line)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <AlternativeSheet
        visible={sheetSlot !== null}
        slot={sheetSlot}
        fridgeIngredients={fridgeIngredients}
        onClose={() => setSheetSlot(null)}
        onUseFridge={() => {
          if (sheetSlot) alternative.ask(sheetSlot, 'fridge');
          setSheetSlot(null);
        }}
        onScanFridge={() => {
          setSheetSlot(null);
          router.push('/(app)/fridge-scan' as Href);
        }}
        onSuggest={() => {
          if (sheetSlot) alternative.ask(sheetSlot, 'ai');
          setSheetSlot(null);
        }}
      />

      {/* Fixed disclaimer, the same text as every other health screen. */}
      <View style={styles.footerNotes}>
        <Disclaimer />
      </View>
    </View>
  );
}

const ALTERNATIVE_FAILURES: Record<string, string> = {
  fridge_scan_not_found: 'There is no fridge scan from today. Scan your fridge first.',
  alternatives_limit: 'You have used all the other options for this chart.',
  llm_consent_required: 'Allow AI processing in your consents first, then try again.',
  chart_not_found: 'This chart could not be found.',
  default: 'Another option could not be made just now. Try again.',
};

function capitalizeFirst(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    wrap: { gap: 22 },
    altAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingVertical: 4 },
    youtubeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    youtubeText: { fontFamily: Font.semibold, fontSize: 14, color: t.ink },
    altActionText: { fontFamily: Font.semibold, fontSize: 13.5, color: t.accent },
    altBlock: { marginTop: 8, padding: 12, borderRadius: 14, backgroundColor: t.mint, gap: 6 },
    altTitle: { fontFamily: Font.semibold, fontSize: 12.5, color: t.inkMuted },
    altError: { fontFamily: Font.regular, fontSize: 12.5, lineHeight: 18, color: t.accent },
    pressed: { opacity: 0.7 },
    hero: {
      backgroundColor: t.mint,
      borderRadius: 20,
      padding: 18,
      gap: 10,
    },
    heroHead: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    heroTitle: { fontFamily: Font.bold, fontSize: 22, letterSpacing: -0.4, color: t.ink },
    bmiText: { fontFamily: Font.semibold, fontSize: 12.5, color: t.accent },
    summary: { fontFamily: Font.regular, fontSize: 13.5, lineHeight: 20, color: t.ink },
    rangeText: { fontFamily: Font.medium, fontSize: 12, color: t.inkMuted },
    targetsStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
      paddingTop: 12,
      marginTop: 2,
    },
    targetCol: { flex: 1, gap: 2 },
    targetDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: t.border, marginHorizontal: 10 },
    targetVal: { fontFamily: Font.bold, fontSize: 14, color: t.ink, fontVariant: ['tabular-nums'] },
    targetLbl: { fontFamily: Font.regular, fontSize: 11.5, color: t.inkMuted },

    tipCallout: {
      borderLeftWidth: 3,
      borderLeftColor: t.accent,
      paddingLeft: 14,
      paddingVertical: 2,
      gap: 3,
    },
    tipLabel: { fontFamily: Font.semibold, fontSize: 12.5, color: t.accent },
    tipBody: { fontFamily: Font.regular, fontSize: 13.5, lineHeight: 20, color: t.ink },

    section: { gap: 10 },
    sectionHeading: { fontFamily: Font.bold, fontSize: 17, letterSpacing: -0.2, color: t.ink },
    ruledList: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border },
    slotRow: {
      paddingVertical: 13,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
      gap: 6,
    },
    lastRow: { borderBottomWidth: 0 },
    slotHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
    slotTitle: { fontFamily: Font.semibold, fontSize: 15, color: t.ink },
    slotTime: { fontFamily: Font.medium, fontSize: 12.5, color: t.accent, fontVariant: ['tabular-nums'] },
    itemsCol: { gap: 4 },
    itemRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 14 },
    itemFood: { flex: 3, minWidth: 0, fontFamily: Font.regular, fontSize: 13.5, lineHeight: 19, color: t.ink },
    itemPortion: { flex: 2, minWidth: 0, fontFamily: Font.medium, fontSize: 12.5, color: t.inkMuted, textAlign: 'right' },
    slotNote: { fontFamily: Font.regular, fontSize: 12, lineHeight: 17, color: t.inkMuted },

    tabBar: {
      flexDirection: 'row',
      backgroundColor: t.surfaceSoft,
      borderRadius: 12,
      padding: 3,
      gap: 3,
    },
    tabBtn: {
      flex: 1,
      minHeight: 34,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
    },
    tabBtnActive: { backgroundColor: t.card },
    tabText: { fontFamily: Font.medium, fontSize: 12, color: t.inkMuted },
    tabTextActive: { fontFamily: Font.semibold, color: t.ink },

    guideRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 12,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
    },
    guideNum: { fontFamily: Font.semibold, fontSize: 12, color: t.accent, fontVariant: ['tabular-nums'], width: 20 },
    guideText: { flex: 1, fontFamily: Font.regular, fontSize: 13.5, lineHeight: 20, color: t.ink },

    footerNotes: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
      paddingTop: 14,
      gap: 8,
    },
    footerBody: { fontFamily: Font.regular, fontSize: 12.5, lineHeight: 18, color: t.inkMuted },
    disclaimer: { fontFamily: Font.regular, fontSize: 11.5, lineHeight: 17, color: t.inkMuted },
  });
}
