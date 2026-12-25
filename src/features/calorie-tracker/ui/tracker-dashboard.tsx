import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '@shared/ui';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { type CalorieDay, type CalorieMeal, type MacroTotals } from '@entities/calorie-tracker';
import { AnalyzingMealCard, useFoodScanPhoto, useFoodScans, type FoodScanView, type MealScanResult } from '@entities/food-scan';
import { tapConfirm, tapSelection } from '@shared/lib';
import { goBackOr } from '@shared/ui';
import { FlatDock, type DockItem } from '@shared/ui/bottom-dock';
import { Disclaimer } from '@shared/ui/disclaimer';
import { Font } from '@shared/ui/theme';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { useMealScanner } from '../model/use-meal-scanner';
import { TrackerProgress } from './tracker-progress';
import { TrackerScannerModal } from './tracker-scanner-modal';
import { TRACKER_TOKENS, type TrackerTokens } from '@shared/ui/theme/tracker-tokens';

const HERO_RING = 86;
const HERO_STROKE = 8;

const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTH_NAMES = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

const round = (n: number): number => Math.round(n);
const round1 = (n: number): number => Math.round(n * 10) / 10;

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

function formatSelectedEyebrow(key: string): string {
  const d = new Date(`${key}T00:00:00`);
  const dayName = WEEKDAY_NAMES[(d.getDay() + 6) % 7].toUpperCase();
  const monthName = MONTH_NAMES[d.getMonth()];
  return `${dayName}, ${d.getDate()} ${monthName}`;
}

function getCurrentWeek(): { letter: string; fullDay: string; dateNum: number; key: string }[] {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return {
      letter: WEEKDAY_LETTERS[i],
      fullDay: WEEKDAY_NAMES[i],
      dateNum: d.getDate(),
      key: toLocalDateKey(d),
    };
  });
}

function HeroRing({
  fraction,
  color,
  trackColor,
  iconColor,
}: {
  fraction: number;
  color: string;
  trackColor: string;
  iconColor: string;
}) {
  const radius = (HERO_RING - HERO_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <View style={{ width: HERO_RING, height: HERO_RING, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={HERO_RING} height={HERO_RING}>
        <Circle cx={HERO_RING / 2} cy={HERO_RING / 2} r={radius} stroke={trackColor} strokeWidth={HERO_STROKE} fill="none" />
        {fraction > 0 ? (
          <Circle
            cx={HERO_RING / 2}
            cy={HERO_RING / 2}
            r={radius}
            stroke={color}
            strokeWidth={HERO_STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference * fraction} ${circumference}`}
            transform={`rotate(-90 ${HERO_RING / 2} ${HERO_RING / 2})`}
          />
        ) : null}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="flame-outline" size={24} color={iconColor} />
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
        style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: t.mintBadge }}
        contentFit="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: t.mintBadge,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name="restaurant-outline" size={20} color={t.accent} />
    </View>
  );
}

type TabKey = 'home' | 'progress';

// Sub-screens opened from the tracker return here, so back lands on the tracker home.
const CALORIE_HOME_RETURN = '/calorie-tracker?home=true';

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
  const query = useLocalSearchParams<{ progress?: string; return?: string; log?: string }>();
  const tab: TabKey = query.progress === 'true' ? 'progress' : 'home';
  const setTab = (next: TabKey) =>
    router.replace(
      (next === 'progress'
        ? { pathname: '/(app)/calorie-tracker', params: { progress: 'true', ...(query.return ? { return: query.return } : {}) } }
        : { pathname: '/(app)/calorie-tracker', params: { home: 'true', ...(query.return ? { return: query.return } : {}) } }) as Href,
    );

  // The day picked on the strip. Until a day is picked, and each time the screen opens, the selected day is today.
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const selectedKey = pickedKey ?? day.date;
  const setSelectedKey = setPickedKey;
  useFocusEffect(useCallback(() => setPickedKey(null), []));
  useEffect(() => setPickedKey(null), [tab, day.date]);
  const [scannerOpen, setScannerOpen] = useState(false);
  // Log from another tracker view opens Home with ?log=true: the scanner opens straight away, and the flag is cleared.
  useEffect(() => {
    if (query.log !== 'true') return;
    setScannerOpen(true);
    router.setParams({ log: undefined });
  }, [query.log, router]);
  const scanner = useMealScanner();
  const [scanPhotoUri, setScanPhotoUri] = useState<string | null>(null);

  useEffect(() => {
    if (scanner.phase === 'done' && scanner.scanId) {
      const id = scanner.scanId;
      scanner.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setScanPhotoUri(null);
      setScannerOpen(false);
      router.push({ pathname: '/(app)/food-scan/[id]', params: { id, return: CALORIE_HOME_RETURN } } as Href);
    } else if (scanner.phase === 'failed' && !scannerOpen) {
      scanner.reset();
      setScanPhotoUri(null);
    }
  }, [scanner, scannerOpen, router]);

  const scansQuery = useFoodScans('meal', 30);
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
  const selectedDayTitle = activeDayData.isToday
    ? 'Today'
    : (weekDays.find((w) => w.key === selectedKey)?.fullDay ?? 'Selected day');

  const macros = [
    { label: 'Protein', eaten: activeDayData.eaten.protein_g, target: target.protein_g, icon: 'barbell-outline' as const },
    { label: 'Carbs', eaten: activeDayData.eaten.carbs_g, target: target.carbs_g, icon: 'nutrition-outline' as const },
    { label: 'Fat', eaten: activeDayData.eaten.fat_g, target: target.fat_g, icon: 'water-outline' as const },
  ];

  const dockLeft: DockItem[] = [
    {
      key: 'home',
      label: 'Today',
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
      renderIcon: (color, focused) => <Ionicons name={focused ? 'trending-up' : 'trending-up-outline'} size={20} color={color} />,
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
      renderIcon: (color) => <Ionicons name="restaurant-outline" size={20} color={color} />,
      onPress: () => {
        tapSelection();
        router.push('/(app)/meal-history' as Href);
      },
    },
    {
      key: 'plan',
      label: 'Plan',
      accessibilityLabel: 'Plan settings',
      focused: false,
      renderIcon: (color) => <Ionicons name="options-outline" size={20} color={color} />,
      onPress: () => {
        tapSelection();
        onSettings();
      },
    },
  ];

  const visibleMeals = recentFirst(activeDayData.meals, activeDayData.isToday);

  return (
    <View style={styles.root}>
      {tab === 'progress' ? (
        <TrackerProgress
          tokens={t}
          loggedDayKeys={loggedDayKeys}
          mealScans={mealScans}
          onBack={() => setTab('home')}
        />
      ) : (
        <View style={{ flex: 1, backgroundColor: t.bg }}>
        {/* App Header: fixed at the top; only the content below scrolls. */}
        <View style={[styles.page, { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: 0 }]}>
          <ScreenHeader
            style={styles.appHeader}
            onBack={() => goBackOr(router, '/(app)/(tabs)/dashboard' as Href)}
            title={"Calorie tracker"}
          />
        </View>
        <ScrollView
          style={{ flex: 1, backgroundColor: t.bg }}
          contentContainerStyle={[
            styles.page,
            { paddingTop: 8, paddingBottom: insets.bottom + 110 },
          ]}
          showsVerticalScrollIndicator={false}>

          {/* Today introduction */}
          <View style={styles.intro}>
            <Text style={styles.eyebrow}>{formatSelectedEyebrow(selectedKey)}</Text>
            <Text style={styles.pageTitle}>{selectedDayTitle}</Text>
            <Text style={styles.pageSubtitle}>A simple view of what you&apos;ve logged.</Text>
          </View>

          {/* 7-day weekday strip */}
          <View style={styles.weekRow}>
            {weekDays.map((wd) => {
              const selected = wd.key === selectedKey;
              return (
                <Pressable
                  key={wd.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${wd.fullDay} ${wd.dateNum}`}
                  accessibilityState={{ selected, disabled: wd.key > day.date }}
                  disabled={wd.key > day.date}
                  onPress={() => {
                    tapSelection();
                    setSelectedKey(wd.key);
                  }}
                  style={({ pressed }) => [
                    styles.dayPill,
                    selected && styles.dayPillSelected,
                    wd.key > day.date && styles.dayPillFuture,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={[styles.dayLetter, selected && styles.dayTextSelected]}>{wd.letter}</Text>
                  <Text style={[styles.dayNum, selected && styles.dayTextSelected]}>{wd.dateNum}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Mint Hero Calorie Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTextCol}>
              <Text style={[styles.eyebrow, over && { color: t.danger }]}>
                {over ? 'CALORIES OVER' : 'CALORIES LEFT'}
              </Text>
              <Text style={[styles.heroValue, over && { color: t.danger }]}>
                {Math.abs(round(left)).toLocaleString()}
              </Text>
              <Text style={styles.heroSub}>
                {round(activeDayData.eaten.calories).toLocaleString()} of {target.calories.toLocaleString()} kcal logged
              </Text>
            </View>

            <HeroRing
              fraction={calFraction}
              color={over ? t.danger : t.accent}
              trackColor={t.ringTrack}
              iconColor={over ? t.danger : t.accent}
            />
          </View>

          {/* 3-Column Macro Cards */}
          <View style={styles.macroRow}>
            {macros.map((m) => {
              const rem = m.target - m.eaten;
              const isOver = rem < 0;
              return (
                <View key={m.label} style={styles.macroCard}>
                  <View style={styles.macroIconTile}>
                    <Ionicons name={m.icon} size={17} color={isOver ? t.danger : t.accent} />
                  </View>
                  <Text style={[styles.macroValue, isOver && { color: t.danger }]}>{Math.abs(round1(rem))} g</Text>
                  <Text style={styles.macroName}>{m.label}</Text>
                  <Text style={styles.macroRemaining}>{isOver ? 'over' : 'remaining'}</Text>
                </View>
              );
            })}
          </View>

          {/* Meals Today Section */}
          <View style={styles.mealsSection}>
            <View style={styles.mealsHeader}>
              <Text style={styles.sectionTitle}>{activeDayData.isToday ? 'Meals today' : 'Meals logged'}</Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  tapSelection();
                  router.push({ pathname: '/(app)/calorie-tracker/meal-history', params: { return: CALORIE_HOME_RETURN } } as Href);
                }}
                style={styles.historyLink}>
                <Text style={styles.historyText}>History</Text>
                <Ionicons name="arrow-forward" size={14} color={t.accent} />
              </Pressable>
            </View>

            <View style={styles.mealsCard}>
              {scanPhotoUri ? <AnalyzingMealCard photoUri={scanPhotoUri} /> : null}

              {visibleMeals.length === 0 && !scanPhotoUri ? (
                <View style={styles.emptyRow}>
                  <View style={styles.mealIconTile}>
                    <Ionicons name="restaurant-outline" size={20} color={t.accent} />
                  </View>
                  <View style={styles.mealTextCol}>
                    <Text style={styles.mealTitle}>No meals logged yet</Text>
                    <Text style={styles.mealSub}>
                      {activeDayData.isToday ? 'Scan your first meal to get started.' : 'No meals logged on this day.'}
                    </Text>
                  </View>
                </View>
              ) : (
                visibleMeals.map((meal, index) => (
                  <Pressable
                    key={meal.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${meal.dish_name}`}
                    onPress={() => {
                      tapSelection();
                      router.push({ pathname: '/(app)/food-scan/[id]', params: { id: meal.id, return: CALORIE_HOME_RETURN } } as Href);
                    }}
                    style={({ pressed }) => [
                      styles.mealRow,
                      index > 0 && styles.mealRowBorder,
                      pressed && styles.pressed,
                    ]}>
                    <MealThumbnail id={meal.id} hasPhoto={photoMap.get(meal.id) ?? false} tokens={t} />
                    <View style={styles.mealTextCol}>
                      <Text style={styles.mealTitle} numberOfLines={1}>
                        {meal.dish_name}
                      </Text>
                      <Text style={styles.mealSub}>
                        {round(meal.calories)} kcal · {formatTime(meal.created_at)}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={t.inkMuted} />
                  </Pressable>
                ))
              )}

              {activeDayData.isToday && visibleMeals.length === 0 && !scanPhotoUri ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Log a meal"
                  onPress={() => {
                    tapConfirm();
                    setScannerOpen(true);
                  }}
                  style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
                  <Ionicons name="add" size={18} color={t.inkInverse} />
                  <Text style={styles.primaryBtnText}>Log a meal</Text>
                </Pressable>
              ) : null}
            </View>
          </View>


          <Disclaimer />
        </ScrollView>
        </View>
      )}

      <FlatDock
        items={[
          ...dockLeft,
          ...(activeDayData.isToday ? [{ key: 'log', label: 'Log', accessibilityLabel: 'Log a meal', focused: false, renderIcon: (color: string) => <Ionicons name="add-circle-outline" size={22} color={color} />, onPress: () => { tapConfirm(); setScannerOpen(true); } }] : []),
          ...dockRight,
        ]}
        bottomInset={insets.bottom}
      />


      {scannerOpen ? (
        <TrackerScannerModal
          visible
          scanner={scanner}
          onSubmitted={setScanPhotoUri}
          onClose={() => setScannerOpen(false)}
        />
      ) : null}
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
      gap: 4,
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
    weekRow: {
      flexDirection: 'row',
      gap: 5,
    },
    dayPill: {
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
    dayPillFuture: { opacity: 0.35 },
    dayPillSelected: {
      backgroundColor: t.accent,
      borderColor: t.accent,
    },
    dayLetter: {
      fontFamily: Font.medium,
      fontSize: 10,
      lineHeight: 14,
      color: t.inkMuted,
    },
    dayNum: {
      fontFamily: Font.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: t.ink,
    },
    dayTextSelected: {
      color: t.inkInverse,
    },
    heroCard: {
      backgroundColor: t.mint,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    heroTextCol: {
      flex: 1,
      gap: 2,
    },
    heroValue: {
      fontFamily: Font.bold,
      fontSize: 43,
      lineHeight: 49,
      letterSpacing: -1.3,
      color: t.ink,
    },
    heroSub: {
      fontFamily: Font.regular,
      fontSize: 13,
      lineHeight: 18,
      color: t.inkMuted,
    },
    macroRow: {
      flexDirection: 'row',
      gap: 8,
    },
    macroCard: {
      flex: 1,
      backgroundColor: t.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.border,
      padding: 10,
      gap: 4,
    },
    macroIconTile: {
      width: 29,
      height: 29,
      borderRadius: 9,
      backgroundColor: t.mintBadge,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    macroValue: {
      fontFamily: Font.bold,
      fontSize: 18,
      lineHeight: 23,
      letterSpacing: -0.3,
      color: t.ink,
    },
    macroName: {
      fontFamily: Font.medium,
      fontSize: 12,
      lineHeight: 16,
      color: t.ink,
    },
    macroRemaining: {
      fontFamily: Font.regular,
      fontSize: 11,
      lineHeight: 14,
      color: t.inkMuted,
    },
    mealsSection: {
      gap: 10,
    },
    mealsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      fontFamily: Font.bold,
      fontSize: 19,
      lineHeight: 24,
      letterSpacing: -0.3,
      color: t.ink,
    },
    historyLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    historyText: {
      fontFamily: Font.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: t.accent,
    },
    mealsCard: {
      backgroundColor: t.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      padding: 16,
      gap: 14,
    },
    emptyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    mealIconTile: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: t.mintBadge,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mealRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    mealRowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
      paddingTop: 12,
    },
    mealTextCol: {
      flex: 1,
      gap: 2,
    },
    dietTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    mealTitle: {
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.ink,
    },
    mealSub: {
      fontFamily: Font.regular,
      fontSize: 13,
      lineHeight: 18,
      color: t.inkMuted,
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
    pressed: {
      opacity: 0.78,
    },
  });
}
