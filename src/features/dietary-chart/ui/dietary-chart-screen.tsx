import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePlanAnswers } from '@entities/calorie-tracker';
import { useDietaryChart, useDietaryChartById, useDietaryHistory, type DietaryChartHistoryItem } from '@entities/dietary-chart';
import { tapSelection } from '@shared/lib';
import { Button, goBackOr, ScreenHeader } from '@shared/ui';
import { Disclaimer } from '@shared/ui/disclaimer';
import { Font, useResolvedScheme } from '@shared/ui/theme';
import { TRACKER_TOKENS, type TrackerTokens } from '@shared/ui/theme/tracker-tokens';

import { useDietaryChartRequest } from '../model/use-dietary-chart-request';
import { addDays, dayOfTimestamp, formatChartDay, indiaHourNow, todayIndiaKey, weekKeysOf } from '../model/chart-day';
import { DietChartSection } from './diet-chart-section';
import { DEFAULT_MEAL_TIMES, DietPlanForm, DietPlanWaiting, type MealTimesChoice } from './diet-plan-form';

const GOAL_LABEL: Record<string, string> = { stay_healthy: 'Stay healthy', build_muscle: 'Build muscle', lose_weight: 'Lose weight' };
const DIET_LABEL: Record<string, string> = { vegetarian: 'Vegetarian', eggetarian: 'Eggetarian', non_vegetarian: 'Non-vegetarian', vegan: 'Vegan', jain: 'Jain' };

const FAILURES: Record<string, string> = {
  meal_times_required: 'Pick your breakfast, lunch and dinner times first.',
  tomorrow_too_early: 'Tomorrow’s plan can be asked for from 8 pm tonight.',
  basics_missing: 'Add your height and weight in your profile first, then try again.',
  llm_consent_required: 'Allow AI processing in your consents first, then try again.',
  goal_not_suitable: 'That goal does not suit your BMI. Change it in the calorie tracker.',
  rate_limited: 'You have made many charts today. Try again tomorrow.',
};

// The diet chart: a calendar of the week, the chart of the day picked, the button to make today's chart, and the list of earlier days.
// Every day keeps its own chart, so a day with a chart shows a dot and can be opened.
export function DietaryChartScreen({ initialDay }: { initialDay?: string }) {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const plan = usePlanAnswers();
  const latest = useDietaryChart();
  const history = useDietaryHistory(3);
  const make = useDietaryChartRequest();

  const todayKey = todayIndiaKey();
  const [picked, setPicked] = useState<string | null>(initialDay && initialDay !== todayKey ? initialDay : null);
  const day = picked ?? todayKey;
  const isToday = day === todayKey;

  const itemByDay = useMemo(() => new Map((history.data ?? []).map((item) => [item.day, item] as const)), [history.data]);
  const pickedItem: DietaryChartHistoryItem | null = isToday ? null : (itemByDay.get(day) ?? null);
  const viewed = useDietaryChartById(pickedItem?.id ?? null);
  const shown = isToday ? latest.data : viewed.data;
  const hasTodayChart = latest.data ? dayOfTimestamp(latest.data.created_at) === todayKey : false;
  const working = make.phase === 'working';
  // Tomorrow's plan can be asked for from 8 pm India time, and only once.
  const nightNow = indiaHourNow() >= 20;
  const tomorrowKey = addDays(todayKey, 1);
  const hasTomorrow = (history.data ?? []).some((item) => item.day === tomorrowKey);
  const [planning, setPlanning] = useState<'today' | 'tomorrow' | null>(null);
  // The plan settings no longer match the chart shown for today.
  const chartNow = latest.data;
  const changed = !!chartNow && !!plan.data && (chartNow.goal !== plan.data.goal || chartNow.diet_type !== plan.data.diet_type || (chartNow.chart.focus ?? null) !== (plan.data.focus ?? null));
  const planRequest = (times: MealTimesChoice, day: 'today' | 'tomorrow', redesign: boolean) => {
    if (!plan.data) return;
    make.request({ goal: plan.data.goal, diet_type: plan.data.diet_type, ...(plan.data.focus ? { focus: plan.data.focus } : {}), day, meal_times: times, redesign });
  };
  const weekDays = weekKeysOf(todayKey);
  const withChart = new Set((history.data ?? []).map((item) => item.day));
  if (hasTodayChart) withChart.add(todayKey);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[styles.page, { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: 0 }]}>
        <ScreenHeader
          style={styles.appHeader}
          onBack={() => {
            tapSelection();
            goBackOr(router, '/(app)/calorie-tracker' as Href);
          }}
          title="Diet chart"
        />
      </View>
      {/* Keyed by the day: picking another day starts that day's chart at the top. */}
      <ScrollView
        key={day}
        style={{ flex: 1, backgroundColor: t.bg }}
        contentContainerStyle={[styles.page, { paddingTop: 8, paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        showsVerticalScrollIndicator={false}>
        {latest.isPending || plan.isPending ? (
          <ActivityIndicator color={t.accent} />
        ) : (
          <>
            <View style={styles.intro}>
              <Text style={styles.pageTitle}>Your diet chart</Text>
              <Text style={styles.pageSubtitle}>
                {plan.data
                  ? `${GOAL_LABEL[plan.data.goal] ?? plan.data.goal} · ${DIET_LABEL[plan.data.diet_type] ?? plan.data.diet_type}`
                  : 'Set up your calorie plan to get a chart'}
              </Text>
            </View>

            <View style={styles.week} accessibilityRole="tablist">
              {weekDays.map((key) => {
                const selected = key === day;
                const future = key > todayKey;
                const dayNumber = Number(key.slice(8));
                const letter = new Date(`${key}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short' }).charAt(0);
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    accessibilityLabel={`${formatChartDay(key)}${withChart.has(key) ? ', has a chart' : ''}`}
                    accessibilityState={{ selected, disabled: future }}
                    disabled={future}
                    onPress={() => {
                      tapSelection();
                      setPicked(key === todayKey ? null : key);
                    }}
                    style={({ pressed }) => [styles.dayCell, selected && styles.dayCellSelected, future && styles.dayCellFuture, pressed && styles.pressed]}>
                    <Text style={[styles.dayLetter, selected && styles.dayTextSelected]}>{letter}</Text>
                    <Text style={[styles.dayNumber, selected && styles.dayTextSelected]}>{dayNumber}</Text>
                  </Pressable>
                );
              })}
            </View>

            {!isToday ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to today's chart"
                onPress={() => {
                  tapSelection();
                  setPicked(null);
                }}
                style={styles.backLink}>
                <Text style={styles.backLinkText}>Back to today&apos;s chart</Text>
              </Pressable>
            ) : null}

            {shown ? (
              <DietChartSection chart={shown.chart} chartId={shown.id} dayLabel={isToday ? 'Today' : formatChartDay(day)} canChange={isToday} />
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{isToday ? 'No chart yet' : `No chart on ${formatChartDay(day)}`}</Text>
                <Text style={styles.emptyBody}>
                  {isToday ? 'Make a chart from your calorie plan. One chart is kept for each day.' : 'A chart is kept only for the days one was made.'}
                </Text>
              </View>
            )}

            {isToday && hasTodayChart && changed ? (
              <View style={styles.changedCard}>
                <Text style={styles.changedTitle}>Your plan settings changed</Text>
                <Text style={styles.changedBody}>Today&apos;s diet was made with your older settings. Redesign it to match.</Text>
                <Button
                  label={working ? 'Redesigning' : "Redesign today's diet"}
                  loading={working}
                  onPress={() => {
                    tapSelection();
                    planRequest({ ...(chartNow?.chart.meal_times ?? DEFAULT_MEAL_TIMES) }, 'today', true);
                  }}
                />
                {make.phase === 'failed' ? <Text style={styles.errorText}>{FAILURES[make.failure ?? ''] ?? 'The chart could not be made just now. Please try again.'}</Text> : null}
              </View>
            ) : null}

            {isToday && !hasTodayChart && plan.data ? (
              working ? (
                <DietPlanWaiting title="We're working on today's diet plan" body="You can come back later. We'll notify you when it's ready." />
              ) : (
                <DietPlanForm
                  title="Plan my diet for today"
                  subtitle="Tell us when you eat, and we will build today's meals around those times."
                  submitLabel="Plan my diet"
                  failure={make.phase === 'failed' ? (FAILURES[make.failure ?? ''] ?? 'The plan could not be made just now. Please try again.') : null}
                  onSubmit={(times) => {
                    tapSelection();
                    planRequest(times, 'today', false);
                  }}
                />
              )
            ) : null}

            {isToday && hasTodayChart && nightNow && !hasTomorrow && plan.data && planning !== 'tomorrow' ? (
              <Pressable accessibilityRole="button" onPress={() => { tapSelection(); setPlanning('tomorrow'); }} style={({ pressed }) => [styles.tomorrowCard, pressed && styles.pressed]}>
                <Text style={styles.tomorrowTitle}>Plan my tomorrow diet</Text>
                <Text style={styles.changedBody}>Tomorrow&apos;s plan is ready to ask for from now.</Text>
              </Pressable>
            ) : null}

            {planning === 'tomorrow' && plan.data && !hasTomorrow && make.phase !== 'done' ? (
              working ? (
                <DietPlanWaiting title="We're working on tomorrow's diet plan" body="You can come back later. We'll notify you when it's ready." />
              ) : (
                <DietPlanForm
                  title="Plan my diet for tomorrow"
                  subtitle="Tell us when you will eat tomorrow, and we will build those meals around the times."
                  submitLabel="Plan my tomorrow diet"
                  failure={make.phase === 'failed' ? (FAILURES[make.failure ?? ''] ?? 'The plan could not be made just now. Please try again.') : null}
                  onSubmit={(times) => {
                    tapSelection();
                    planRequest(times, 'tomorrow', false);
                  }}
                />
              )
            ) : null}

            {isToday && !hasTodayChart && !plan.data ? (
              (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Set up your calorie plan first</Text>
                  <Text style={styles.emptyBody}>The chart uses the goal and diet you choose in the calorie tracker.</Text>
                  <Button label="Open calorie tracker" variant="secondary" onPress={() => router.push('/(app)/calorie-tracker' as Href)} />
                </View>
              )
            ) : null}

            {history.data && history.data.length > 0 ? (
              <View style={styles.historySection}>
                <View style={styles.historyHeader}>
                  <Text style={styles.sectionTitle}>History</Text>
                  {history.data.length >= 3 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="See all diet charts"
                      hitSlop={8}
                      onPress={() => {
                        tapSelection();
                        router.push('/(app)/dietary-history' as Href);
                      }}
                      style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
                      <Text style={styles.showMoreText}>See all</Text>
                    </Pressable>
                  ) : null}
                </View>
                <View style={styles.card}>
                  {history.data.slice(0, 3).map((item: DietaryChartHistoryItem, index: number) => {
                    const isItemToday = item.day === todayKey;
                    const selected = item.day === day;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Open the chart for ${isItemToday ? 'today' : formatChartDay(item.day)}`}
                        onPress={() => {
                          tapSelection();
                          setPicked(isItemToday ? null : item.day);
                        }}
                        style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, selected && styles.rowSelected, pressed && styles.pressed]}>
                        <View style={styles.rowText}>
                          <Text style={styles.rowTitle}>{isItemToday ? 'Today' : formatChartDay(item.day)}</Text>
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
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Disclaimer />
          </>
        )}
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
    week: { flexDirection: 'row', gap: 5 },
    dayCell: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 7,
      borderRadius: 12,
      backgroundColor: t.card,
      borderWidth: 1,
      borderColor: t.border,
      gap: 4,
    },
    dayCellSelected: { backgroundColor: t.accent, borderColor: t.accent },
    dayCellFuture: { opacity: 0.35 },
    dayLetter: { fontFamily: Font.medium, fontSize: 10, lineHeight: 14, color: t.inkMuted },
    dayNumber: { fontFamily: Font.semibold, fontSize: 13, lineHeight: 18, color: t.ink },
    dayTextSelected: { color: t.inkInverse },
    backLink: { alignSelf: 'flex-start', paddingVertical: 4, minHeight: 44, justifyContent: 'center' },
    backLinkText: { fontFamily: Font.semibold, fontSize: 14, color: t.accent },
    emptyCard: { backgroundColor: t.card, borderRadius: 20, padding: 16, gap: 8 },
    emptyTitle: { fontFamily: Font.bold, fontSize: 17, color: t.ink },
    emptyBody: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19, color: t.inkMuted },
    makeBlock: { gap: 8 },
    errorText: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: t.accent },
    historySection: { gap: 10 },
    sectionTitle: { fontFamily: Font.bold, fontSize: 17, letterSpacing: -0.2, color: t.ink },
    card: { backgroundColor: t.card, borderRadius: 20, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 56 },
    rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border },
    rowSelected: { backgroundColor: t.mint },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { fontFamily: Font.semibold, fontSize: 15, color: t.ink },
    rowValue: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    chevron: { fontFamily: Font.semibold, fontSize: 18, color: t.inkMuted },
    changedCard: { backgroundColor: t.mint, borderRadius: 20, padding: 16, gap: 10 },
    changedTitle: { fontFamily: Font.bold, fontSize: 16, color: t.ink },
    changedBody: { fontFamily: Font.regular, fontSize: 13.5, lineHeight: 19, color: t.inkMuted },
    tomorrowCard: { backgroundColor: t.card, borderRadius: 20, padding: 16, gap: 6, borderWidth: 1, borderColor: t.accent },
    tomorrowTitle: { fontFamily: Font.bold, fontSize: 16, color: t.accent },
    historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    seeAll: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
    showMore: { alignSelf: 'stretch', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border },
    showMoreText: { fontFamily: Font.semibold, fontSize: 14, color: t.accent },
    pressed: { opacity: 0.7 },
  });
}
