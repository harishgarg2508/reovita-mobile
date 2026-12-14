import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { usePlanAnswers, type CalorieDay, type CalorieMeal, type MacroTotals } from '@entities/calorie-tracker';
import { AnalyzingMealCard, useFoodScanPhoto, useFoodScans, type FoodScanView, type MealScanResult } from '@entities/food-scan';
import { tapConfirm, tapSelection } from '@shared/lib';
import { goBackOr } from '@shared/ui';
import { AnimatedDock, type DockItem } from '@shared/ui/bottom-dock';
import { Disclaimer } from '@shared/ui/disclaimer';
import { Font } from '@shared/ui/theme';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { GOALS } from './goal-quiz';
import { TrackerProgress } from './tracker-progress';
import { useMealScanner } from '../model/use-meal-scanner';
import { TrackerScannerModal } from './tracker-scanner-modal';
import { TRACKER_TOKENS, type TrackerTokens } from './tracker.tokens';

const HERO_RING = 92;
const HERO_STROKE = 9;
const MACRO_RING = 54;
const MACRO_STROKE = 5.5;
const DAY_RING = 34;
const DAY_STROKE = 2;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const round = (n: number): number => Math.round(n);

function share(eaten: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(1, Math.max(0, eaten / target));
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentWeek(): { label: string; dateNum: number; key: string }[] {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return { label: WEEKDAYS[i], dateNum: d.getDate(), key: toLocalDateKey(d) };
  });
}

function RingProgress({
  size,
  strokeWidth,
  fraction,
  color,
  trackColor,
  icon,
  iconColor,
  iconSize,
}: {
  size: number;
  strokeWidth: number;
  fraction: number;
  color: string;
  trackColor: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconSize: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
        {fraction > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference * fraction} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={iconSize} color={iconColor} />
        </View>
      </View>
    </View>
  );
}

// The meals to list: on today, the three newest uploads, newest first; on another day, all of its meals, newest first.
function recentFirst<T extends { created_at: string }>(meals: T[], isToday: boolean): T[] {
  const sorted = [...meals].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return isToday ? sorted.slice(0, 3) : sorted;
}

function MealThumbnail({ id, hasPhoto, tokens: t }: { id: string; hasPhoto: boolean; tokens: TrackerTokens }) {
  const photo = useFoodScanPhoto(id, hasPhoto);
  if (photo.data) {
    return (
      <Image
        source={{ uri: photo.data }}
        style={{ width: 66, height: 66, borderRadius: 14, backgroundColor: t.surfaceSoft }}
        contentFit="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: 66,
        height: 66,
        borderRadius: 14,
        backgroundColor: t.surfaceSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name="restaurant-outline" size={24} color={t.inkMuted} />
    </View>
  );
}

type TabKey = 'home' | 'progress';

// The day: calories left in a ring, protein, carbs and fat each with its own ring card, the meals scanned, a suggestion,
// a progress tab for weight & weekly nutrition, and the floating scan button.
export function TrackerDashboard({
  day,
  target,
  onSettings,
}: {
  day: CalorieDay;
  target: MacroTotals;
  onSettings: () => void;
}) {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // The tab is the address: ?progress=true is Progress, ?home=true (or nothing) is Home.
  const query = useLocalSearchParams<{ progress?: string }>();
  const tab: TabKey = query.progress === 'true' ? 'progress' : 'home';
  const setTab = (next: TabKey) => router.replace((next === 'progress' ? { pathname: '/(app)/calorie-tracker', params: { progress: 'true' } } : { pathname: '/(app)/calorie-tracker', params: { home: 'true' } }) as Href);
  const [selectedKey, setSelectedKey] = useState<string>(day.date);
  const [scannerOpen, setScannerOpen] = useState(false);
  // The scan lives here, not in the scanner, so it keeps going after the scanner is closed. The photo of a scan in progress is shown in the list.
  const scanner = useMealScanner();
  const [scanPhotoUri, setScanPhotoUri] = useState<string | null>(null);
  // The scan finishes outside React state, so this effect reacts to it by updating the screen.
  useEffect(() => {
    if (scanner.phase === 'done' && scanner.scanId) {
      const id = scanner.scanId;
      scanner.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setScanPhotoUri(null);
      setScannerOpen(false);
      router.push({ pathname: '/(app)/food-scan/[id]', params: { id } } as Href);
    } else if (scanner.phase === 'failed' && !scannerOpen) {
      // Nobody is looking at a failed scan any more, so it is cleared.
      scanner.reset();
      setScanPhotoUri(null);
    }
  }, [scanner, scannerOpen, router]);

  const scansQuery = useFoodScans('meal', 3);
  const planAnswers = usePlanAnswers();
  const goalLabel = GOALS.find((g) => g.value === planAnswers.data?.goal)?.label ?? null;
  const mealScans = useMemo(
    () => (scansQuery.data ?? []) as FoodScanView<MealScanResult>[],
    [scansQuery.data],
  );

  const photoMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const s of mealScans) {
      map.set(s.id, Boolean(s.has_photo));
    }
    return map;
  }, [mealScans]);

  const loggedDayKeys = useMemo(() => {
    const set = new Set<string>();
    if (day.meals.length > 0) set.add(day.date);
    for (const s of mealScans) {
      set.add(toLocalDateKey(new Date(s.created_at)));
    }
    return set;
  }, [day.date, day.meals.length, mealScans]);

  const weekDays = useMemo(() => getCurrentWeek(), []);

  // Use server-computed today totals when viewing today; aggregate from meal scans when inspecting another day this week.
  const activeDayData = useMemo(() => {
    if (selectedKey === day.date) {
      return { eaten: day.eaten, meals: day.meals, isToday: true };
    }
    const matching = mealScans.filter((s) => toLocalDateKey(new Date(s.created_at)) === selectedKey);
    const eaten: MacroTotals = matching.reduce(
      (acc, s) => ({
        calories: acc.calories + s.result.total.calories,
        protein_g: acc.protein_g + s.result.total.protein_g,
        carbs_g: acc.carbs_g + s.result.total.carbs_g,
        fat_g: acc.fat_g + s.result.total.fat_g,
      }),
      { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
    );
    const meals: CalorieMeal[] = matching.map((s) => ({
      id: s.id,
      dish_name: s.result.dish_name,
      calories: s.result.total.calories,
      protein_g: s.result.total.protein_g,
      carbs_g: s.result.total.carbs_g,
      fat_g: s.result.total.fat_g,
      created_at: s.created_at,
    }));
    return { eaten, meals, isToday: false };
  }, [day.date, day.eaten, day.meals, mealScans, selectedKey]);

  const left = target.calories - activeDayData.eaten.calories;
  const over = left < 0;
  const calFraction = share(activeDayData.eaten.calories, target.calories);

  const macros = [
    {
      label: 'Protein',
      eaten: activeDayData.eaten.protein_g,
      target: target.protein_g,
      color: t.protein,
      icon: 'barbell' as const,
    },
    {
      label: 'Carbs',
      eaten: activeDayData.eaten.carbs_g,
      target: target.carbs_g,
      color: t.carbs,
      icon: 'nutrition' as const,
    },
    {
      label: 'Fats',
      eaten: activeDayData.eaten.fat_g,
      target: target.fat_g,
      color: t.fat,
      icon: 'water' as const,
    },
  ];

  const dayRadius = (DAY_RING - DAY_STROKE) / 2;

  const dockLeft: DockItem[] = [
    {
      key: 'home',
      label: 'Home',
      focused: tab === 'home',
      renderIcon: (color, focused) => <Ionicons name={focused ? 'home' : 'home-outline'} size={21} color={color} />,
      onPress: () => {
        tapSelection();
        setTab('home');
      },
    },
    {
      key: 'progress',
      label: 'Progress',
      focused: tab === 'progress',
      renderIcon: (color, focused) => <Ionicons name={focused ? 'stats-chart' : 'stats-chart-outline'} size={20} color={color} />,
      onPress: () => {
        tapSelection();
        setTab('progress');
      },
    },
  ];

  const dockRight: DockItem[] = [
    {
      key: 'meals',
      label: 'Meals',
      accessibilityLabel: 'Meal history',
      focused: false,
      renderIcon: (color) => <Ionicons name="list-outline" size={21} color={color} />,
      onPress: () => {
        tapSelection();
        router.push('/(app)/calorie-tracker/meal-history' as Href);
      },
    },
    {
      key: 'settings',
      label: 'Settings',
      focused: false,
      renderIcon: (color) => <Ionicons name="settings-outline" size={20} color={color} />,
      onPress: () => {
        tapSelection();
        onSettings();
      },
    },
  ];

  return (
    <View style={styles.root}>
      {tab === 'progress' ? (
        <TrackerProgress tokens={t} mealScans={mealScans} goalLabel={goalLabel} />
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: t.bg }}
          contentContainerStyle={[
            styles.page,
            { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: insets.bottom + 110 },
          ]}
          showsVerticalScrollIndicator={false}>
          {/* Header: Back and title */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={8}
                onPress={() => goBackOr(router, '/(app)/(tabs)/dashboard' as Href)}
                style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}>
                <Ionicons name="chevron-back" size={20} color={t.ink} />
              </Pressable>
              <Text style={styles.brandTitle}>Calorie tracker</Text>
            </View>
          </View>

          {/* 7-day circular weekday strip */}
          <View style={styles.weekRow}>
            {weekDays.map((wd) => {
              const selected = wd.key === selectedKey;
              const done = loggedDayKeys.has(wd.key);
              const ringColor = selected ? t.ink : done ? t.dayDone : t.ringTrack;
              return (
                <Pressable
                  key={wd.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${wd.label} ${wd.dateNum}`}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    tapSelection();
                    setSelectedKey(wd.key);
                  }}
                  style={({ pressed }) => [styles.dayPill, selected && styles.dayPillSelected, pressed && styles.pressed]}>
                  <Text style={[styles.dayLabel, selected && styles.dayLabelSelected]}>{wd.label}</Text>
                  <View style={styles.dayCircleWrap}>
                    <Svg width={DAY_RING} height={DAY_RING}>
                      <Circle
                        cx={DAY_RING / 2}
                        cy={DAY_RING / 2}
                        r={dayRadius}
                        stroke={ringColor}
                        strokeWidth={selected ? 2.5 : DAY_STROKE}
                        strokeDasharray={selected || done ? undefined : '3 3'}
                        fill="none"
                      />
                    </Svg>
                    <View style={styles.dayNumCenter} pointerEvents="none">
                      <Text style={[styles.dayNum, selected && styles.dayNumSelected]}>{wd.dateNum}</Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Hero Calories Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTextCol}>
              <Text style={[styles.heroValue, over && { color: t.danger }]}>{Math.abs(round(left))}</Text>
              <Text style={styles.heroLabel}>{over ? 'Calories over' : 'Calories left'}</Text>
              <Text style={styles.heroSub}>
                {round(activeDayData.eaten.calories)} of {target.calories} kcal eaten
              </Text>
            </View>

            <RingProgress
              size={HERO_RING}
              strokeWidth={HERO_STROKE}
              fraction={calFraction}
              color={over ? t.danger : t.ink}
              trackColor={t.ringTrack}
              icon="flame"
              iconColor={over ? t.danger : t.ink}
              iconSize={24}
            />
          </View>

          {/* 3-Column Macro Cards */}
          <View style={styles.macroRow}>
            {macros.map((m) => {
              const rem = m.target - m.eaten;
              const isOver = rem < 0;
              return (
                <View key={m.label} style={styles.macroCard}>
                  <View style={styles.macroTop}>
                    <Text style={[styles.macroValue, isOver && { color: t.danger }]}>{Math.abs(round(rem))}g</Text>
                    <Text style={styles.macroLabel} numberOfLines={1}>
                      {m.label} {isOver ? 'over' : 'left'}
                    </Text>
                  </View>
                  <View style={styles.macroRingCenter}>
                    <RingProgress
                      size={MACRO_RING}
                      strokeWidth={MACRO_STROKE}
                      fraction={share(m.eaten, m.target)}
                      color={isOver ? t.danger : m.color}
                      trackColor={t.ringTrack}
                      icon={m.icon}
                      iconColor={isOver ? t.danger : m.color}
                      iconSize={16}
                    />
                  </View>
                </View>
              );
            })}
          </View>

          {/* Suggestion Card */}
          {activeDayData.isToday && day.suggestion ? (
            <View style={styles.suggestionCard}>
              <View style={styles.suggestionHeader}>
                <Ionicons name="sparkles-outline" size={16} color={t.ink} />
                <Text style={styles.suggestionTitle}>Suggestion</Text>
              </View>
              <Text style={styles.suggestionBody}>{day.suggestion}</Text>
            </View>
          ) : null}

          {/* Recently uploaded / Today's meals */}
          <View style={styles.mealsSection}>
            <View style={styles.mealsHeader}>
              <Text style={styles.sectionTitle}>
                {activeDayData.isToday ? 'Recently uploaded' : 'Meals logged'}
              </Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  tapSelection();
                  router.push('/(app)/calorie-tracker/meal-history' as Href);
                }}>
                <Text style={styles.seeAllText}>See all</Text>
              </Pressable>
            </View>

            {scanner.phase === 'working' && scanPhotoUri && activeDayData.isToday ? (
              <View style={{ marginBottom: 12 }}>
                <AnalyzingMealCard photoUri={scanPhotoUri} />
              </View>
            ) : null}

            {activeDayData.meals.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {activeDayData.isToday
                    ? 'No meals yet today. Tap + to scan your meal.'
                    : 'No meals logged on this day.'}
                </Text>
              </View>
            ) : (
              recentFirst(activeDayData.meals, activeDayData.isToday).map((meal) => (
                <Pressable
                  key={meal.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${meal.dish_name}`}
                  onPress={() => {
                    tapSelection();
                    router.push({ pathname: '/(app)/food-scan/[id]', params: { id: meal.id } } as Href);
                  }}
                  style={({ pressed }) => [styles.mealCard, pressed && styles.pressed]}>
                  <MealThumbnail id={meal.id} hasPhoto={photoMap.get(meal.id) ?? false} tokens={t} />
                  <View style={styles.mealBody}>
                    <View style={styles.mealTopRow}>
                      <Text style={styles.mealName} numberOfLines={1}>
                        {meal.dish_name}
                      </Text>
                      <View style={styles.timeBadge}>
                        <Text style={styles.timeText}>{formatTime(meal.created_at)}</Text>
                      </View>
                    </View>

                    <View style={styles.mealKcalRow}>
                      <Ionicons name="flame" size={14} color={t.ink} />
                      <Text style={styles.mealKcal}>{round(meal.calories)} calories</Text>
                    </View>

                    <View style={styles.mealMacrosRow}>
                      <View style={styles.mealMacroItem}>
                        <Ionicons name="barbell" size={12} color={t.protein} />
                        <Text style={styles.mealMacroText}>{round(meal.protein_g)}g</Text>
                      </View>
                      <View style={styles.mealMacroItem}>
                        <Ionicons name="nutrition" size={12} color={t.carbs} />
                        <Text style={styles.mealMacroText}>{round(meal.carbs_g)}g</Text>
                      </View>
                      <View style={styles.mealMacroItem}>
                        <Ionicons name="water" size={12} color={t.fat} />
                        <Text style={styles.mealMacroText}>{round(meal.fat_g)}g</Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              ))
            )}
          </View>

          <Disclaimer />
        </ScrollView>
      )}

      <AnimatedDock
        left={dockLeft}
        right={dockRight}
        activeIndex={tab === 'home' ? 0 : 1}
        centerLabel="Scan a meal"
        centerIcon={<Ionicons name="add" size={30} color={t.inkInverse} />}
        onCenterPress={() => {
          tapConfirm();
          setScannerOpen(true);
        }}
        bottomInset={insets.bottom}
        colors={{
          accent: t.ink,
          inactive: t.inkMuted,
          fabBg: t.ink,
          surface: t.card,
          border: t.border,
        }}
      />

      {scannerOpen ? <TrackerScannerModal visible scanner={scanner} onSubmitted={setScanPhotoUri} onClose={() => setScannerOpen(false)} /> : null}
    </View>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: t.bg,
    },
    page: {
      paddingHorizontal: 18,
      gap: 14,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    circleBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: t.card,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    brandTitle: {
      fontFamily: Font.bold,
      fontSize: 23,
      lineHeight: 28,
      letterSpacing: -0.5,
      color: t.ink,
    },
    weekRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
    },
    dayPill: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 8,
      borderRadius: 18,
      gap: 5,
    },
    dayPillSelected: {
      backgroundColor: t.card,
      shadowColor: t.shadow,
      shadowOpacity: 0.06,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    dayLabel: {
      fontFamily: Font.medium,
      fontSize: 11.5,
      lineHeight: 15,
      color: t.inkMuted,
    },
    dayLabelSelected: {
      fontFamily: Font.semibold,
      color: t.ink,
    },
    dayCircleWrap: {
      width: DAY_RING,
      height: DAY_RING,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayNumCenter: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayNum: {
      fontFamily: Font.medium,
      fontSize: 13,
      lineHeight: 17,
      color: t.inkMuted,
    },
    dayNumSelected: {
      fontFamily: Font.bold,
      color: t.ink,
    },
    heroCard: {
      backgroundColor: t.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 20,
      paddingVertical: 18,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      shadowColor: t.shadow,
      shadowOpacity: 0.04,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    heroTextCol: {
      flex: 1,
      gap: 2,
    },
    heroValue: {
      fontFamily: Font.bold,
      fontSize: 40,
      lineHeight: 46,
      letterSpacing: -1,
      color: t.ink,
    },
    heroLabel: {
      fontFamily: Font.medium,
      fontSize: 14,
      lineHeight: 19,
      color: t.inkMuted,
    },
    heroSub: {
      fontFamily: Font.regular,
      fontSize: 12,
      lineHeight: 16,
      color: t.inkMuted,
      marginTop: 4,
    },
    macroRow: {
      flexDirection: 'row',
      gap: 10,
    },
    macroCard: {
      flex: 1,
      backgroundColor: t.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 13,
      gap: 10,
      shadowColor: t.shadow,
      shadowOpacity: 0.03,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
      elevation: 1,
    },
    macroTop: {
      gap: 1,
    },
    macroValue: {
      fontFamily: Font.bold,
      fontSize: 19,
      lineHeight: 24,
      letterSpacing: -0.4,
      color: t.ink,
    },
    macroLabel: {
      fontFamily: Font.regular,
      fontSize: 11.5,
      lineHeight: 15,
      color: t.inkMuted,
    },
    macroRingCenter: {
      alignItems: 'center',
      paddingVertical: 2,
    },
    suggestionCard: {
      backgroundColor: t.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 14,
      gap: 6,
    },
    suggestionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    suggestionTitle: {
      fontFamily: Font.semibold,
      fontSize: 14,
      lineHeight: 19,
      color: t.ink,
    },
    suggestionBody: {
      fontFamily: Font.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: t.inkMuted,
    },
    mealsSection: {
      gap: 10,
      marginTop: 2,
    },
    mealsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      fontFamily: Font.bold,
      fontSize: 18,
      lineHeight: 23,
      letterSpacing: -0.3,
      color: t.ink,
    },
    seeAllText: {
      fontFamily: Font.medium,
      fontSize: 13.5,
      lineHeight: 18,
      color: t.inkMuted,
    },
    emptyCard: {
      backgroundColor: t.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 18,
    },
    emptyText: {
      fontFamily: Font.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: t.inkMuted,
      textAlign: 'center',
    },
    mealCard: {
      backgroundColor: t.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      shadowColor: t.shadow,
      shadowOpacity: 0.03,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
      elevation: 1,
    },
    mealBody: {
      flex: 1,
      gap: 4,
    },
    mealTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    mealName: {
      flex: 1,
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.ink,
    },
    timeBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: t.surfaceSoft,
    },
    timeText: {
      fontFamily: Font.medium,
      fontSize: 11,
      lineHeight: 14,
      color: t.inkMuted,
    },
    mealKcalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    mealKcal: {
      fontFamily: Font.bold,
      fontSize: 14,
      lineHeight: 19,
      color: t.ink,
    },
    mealMacrosRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginTop: 1,
    },
    mealMacroItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    mealMacroText: {
      fontFamily: Font.medium,
      fontSize: 12,
      lineHeight: 16,
      color: t.inkMuted,
    },
    bottomBarWrap: {
      position: 'absolute',
      left: 18,
      right: 18,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    floatingNav: {
      flex: 1,
      height: 58,
      borderRadius: 29,
      backgroundColor: t.navBg,
      borderWidth: 1,
      borderColor: t.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      paddingHorizontal: 8,
      shadowColor: t.shadow,
      shadowOpacity: 0.08,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 4,
    },
    navItem: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      paddingVertical: 6,
    },
    navLabel: {
      fontFamily: Font.medium,
      fontSize: 11,
      lineHeight: 14,
      color: t.inkMuted,
    },
    navLabelActive: {
      fontFamily: Font.semibold,
      color: t.ink,
    },
    scanFab: {
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: t.ink,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: t.shadow,
      shadowOpacity: 0.16,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 5,
    },
    pressed: {
      opacity: 0.8,
    },
  });
}
