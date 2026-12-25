import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { ScreenHeader } from '@shared/ui';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCalendar, type CalendarFilters, type CalendarItem, type CalendarKind } from '@entities/calendar';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { useFormColors, type FormColors } from '@shared/ui/theme/form-colors';

import { monthRange, monthWeeks, toDay } from '../model/month';

const MVP_CALENDAR_FILTERS: CalendarFilters = {
  report: true,
  measurement: true,
  meal: true,
  fridge: true,
  workout: false,
  timetable: false,
};

// The actions behind the Add events button, for today only. Each opens the screen that does it; back returns to the calendar.
const ADD_EVENTS: { label: string; hint: string; icon: keyof typeof Ionicons.glyphMap; route: string }[] = [
  { label: 'Upload report', hint: 'A lab report, prescription or scan', icon: 'document-text-outline', route: '/(app)/reports/upload' },
  { label: 'Add calories', hint: 'Log what you ate today', icon: 'flame-outline', route: '/(app)/calorie-tracker' },
  { label: 'Scan fridge', hint: 'A photo of your fridge', icon: 'snow-outline', route: '/(app)/fridge-scan' },
  { label: 'Add health log', hint: 'Visits, medicines and reports', icon: 'create-outline', route: '/(app)/medical-history' },
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Each kind has one colour. The grid, the legend and the day sheet all use it.
const KINDS: { kind: CalendarKind; label: string }[] = [
  { kind: 'report', label: 'Report' },
  { kind: 'measurement', label: 'Reading' },
  { kind: 'meal_scan', label: 'Meal' },
  { kind: 'fridge_scan', label: 'Fridge' },
  { kind: 'workout', label: 'Workout' },
  { kind: 'plan', label: 'Timetable' },
];

// The filter chips: each one shows or hides one kind on the calendar. The server does the filtering.
// Workouts and the timetable are not in the MVP, so their chips are not shown and the calendar never asks for them.
const FILTER_CHIPS: { key: keyof CalendarFilters; kind: CalendarKind; label: string }[] = [
  { key: 'report', kind: 'report', label: 'Reports' },
  { key: 'measurement', kind: 'measurement', label: 'Readings' },
  { key: 'meal', kind: 'meal_scan', label: 'Meals' },
  { key: 'fridge', kind: 'fridge_scan', label: 'Fridge' },
];

function kindLabel(kind: CalendarKind): string {
  return KINDS.find((entry) => entry.kind === kind)?.label ?? 'Entry';
}

function kindColor(kind: CalendarKind, colors: FormColors): string {
  switch (kind) {
    case 'report':
      return colors.text;
    case 'measurement':
      return colors.onSoft;
    case 'meal_scan':
    case 'fridge_scan':
      return colors.muted;
    default:
      return colors.accent;
  }
}

function countLabel(count: number): string {
  return count === 1 ? '1 entry' : `${count} entries`;
}

// The global calendar: a month of days with what was logged on each. Tapping a day opens its entries
// in a sheet from the bottom; each entry opens its own detail screen.
export function CalendarScreen() {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState(toDay(today));
  const [sheetOpen, setSheetOpen] = useState(false);
  // The popup of add actions, opened from the day sheet.
  const [addOpen, setAddOpen] = useState(false);
  const [filters, setFilters] = useState<CalendarFilters>(MVP_CALENDAR_FILTERS);
  const toggleFilter = (key: keyof CalendarFilters) => setFilters((current) => ({ ...current, [key]: !current[key] }));

  const range = monthRange(cursor.year, cursor.month);
  const calendar = useCalendar(range.from, range.to, filters);
  const weeks = monthWeeks(cursor.year, cursor.month);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of calendar.data?.items ?? []) {
      map.set(item.date, [...(map.get(item.date) ?? []), item]);
    }
    return map;
  }, [calendar.data]);

  const monthCount = calendar.data?.items.length ?? 0;
  const monthKinds = useMemo(() => new Set((calendar.data?.items ?? []).map((item) => item.kind)), [calendar.data]);
  const dayItems = byDay.get(selected) ?? [];
  const todayKey = toDay(new Date());
  const isToday = selected === todayKey;
  // Day keys are YYYY-MM-DD, so they compare as text. Past days are view only, future days cannot be opened, and only today can add events.
  const isFuture = (day: string) => day > todayKey;

  const monthTitle = new Date(cursor.year, cursor.month, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const selectedTitle = new Date(`${selected}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  // Moving a month selects its first day, so the sheet always matches the grid on screen.
  const moveMonth = (delta: number) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
    setSelected(toDay(next));
  };

  const goToday = () => {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(todayKey);
  };

  const back = () => goBackOr(router, '/dashboard');

  const openAdd = (route: string) => {
    setAddOpen(false);
    router.push(route as never);
  };

  const openEntry = (route: string) => {
    setSheetOpen(false);
    router.push(route as never);
  };

  return (
    <View style={styles.screen}>
      <ScrollView stickyHeaderIndices={[0]} contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: insets.bottom + 40 }]}>
        <ScreenHeader
          style={[styles.bar, { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}
          onBack={back}
          title={"Calendar"}
          right={<><Pressable accessibilityRole="button" accessibilityLabel="Go to today" hitSlop={8} onPress={goToday} style={styles.todayBtn}><Text style={styles.todayText}>Today</Text></Pressable></>}
        />

        <View style={styles.monthRow}>
          <View style={styles.monthText}>
            <Text style={styles.monthTitle}>{monthTitle}</Text>
            <Text style={styles.monthCount}>{calendar.isPending ? 'Loading' : countLabel(monthCount)}</Text>
          </View>
          <View style={styles.monthNav}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => moveMonth(-1)} hitSlop={8} style={styles.round}>
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => moveMonth(1)} hitSlop={8} style={styles.round}>
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </Pressable>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FILTER_CHIPS.map((chip) => {
            const on = filters[chip.key];
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="checkbox"
                accessibilityLabel={chip.label}
                accessibilityState={{ checked: on }}
                onPress={() => toggleFilter(chip.key)}
                style={[styles.chip, on && styles.chipOn]}>
                <View
                  style={[
                    styles.box,
                    on ? { backgroundColor: kindColor(chip.kind, colors), borderColor: kindColor(chip.kind, colors) } : styles.boxOff,
                  ]}>
                  {on ? <Ionicons name="checkmark" size={13} color="#FFFFFF" /> : null}
                </View>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{chip.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.card}>
          <View style={styles.weekRow}>
            {WEEKDAYS.map((label) => (
              <Text key={label} style={styles.weekday}>
                {label}
              </Text>
            ))}
          </View>

          {weeks.map((week, index) => (
            <View key={index} style={styles.weekRow}>
              {week.map((day, column) => {
                if (day === null) return <View key={column} style={styles.cell} />;
                const items = byDay.get(day) ?? [];
                const kinds = [...new Set(items.map((item) => item.kind))].slice(0, 4);
                const isSelected = day === selected;
                const isTodayCell = day === todayKey;
                const future = isFuture(day);
                return (
                  <Pressable
                    key={column}
                    accessibilityRole="button"
                    accessibilityLabel={`${day}, ${countLabel(items.length)}`}
                    accessibilityState={{ selected: isSelected, disabled: future }}
                    disabled={future}
                    onPress={() => {
                      setSelected(day);
                      setSheetOpen(true);
                    }}
                    style={[styles.cell, isSelected && styles.cellSelected, isTodayCell && !isSelected && styles.cellToday, future && styles.cellFuture]}>
                    <Text style={[styles.dayNumber, isSelected && styles.dayNumberSelected, isTodayCell && !isSelected && styles.dayNumberToday]}>
                      {Number(day.slice(8))}
                    </Text>
                    <View style={styles.dots}>
                      {kinds.map((kind) => (
                        <View key={kind} style={[styles.dot, { backgroundColor: isSelected ? colors.bg : kindColor(kind, colors) }]} />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        {monthKinds.size > 0 ? (
          <View style={styles.legend}>
            {KINDS.filter((entry) => monthKinds.has(entry.kind)).map((entry) => (
              <View key={entry.kind} style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: kindColor(entry.kind, colors) }]} />
                <Text style={styles.legendText}>{entry.label}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {calendar.isError ? (
          <View style={styles.notice}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.muted} />
            <Text style={styles.noticeText}>The calendar could not be loaded. Check your connection and try again.</Text>
          </View>
        ) : null}
      </ScrollView>

      <BottomSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} dragHandleOnly>
        <View style={styles.sheetHead}>
          <View style={styles.sheetText}>
            <Text style={styles.sheetTitle}>{selectedTitle}</Text>
            {isToday ? <Text style={styles.sheetMeta}>Today</Text> : null}
          </View>
          {!calendar.isPending && dayItems.length > 0 ? <Text style={styles.sheetMeta}>{countLabel(dayItems.length)}</Text> : null}
        </View>

        <ScrollView style={styles.sheetList} contentContainerStyle={styles.sheetListContent}>
          {calendar.isPending ? <Text style={styles.quiet}>Loading the month.</Text> : null}

          {!calendar.isPending && dayItems.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-clear-outline" size={24} color={colors.muted} />
              <Text style={styles.emptyTitle}>Nothing logged on this day</Text>
              <Text style={[styles.quiet, styles.centered]}>Reports, readings and meals appear here once they are added.</Text>
            </View>
          ) : null}

          {dayItems.map((item, index) => (
            <Pressable
              key={`${item.kind}-${item.ref_id ?? item.title}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`${kindLabel(item.kind)}: ${item.title}`}
              onPress={() => openEntry(item.route)}
              style={styles.entry}>
              <View style={styles.entryText}>
                <Text style={[styles.entryKind, { color: kindColor(item.kind, colors) }]}>{kindLabel(item.kind)}</Text>
                <Text style={styles.entryTitle} numberOfLines={2}>
                  {item.title}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          ))}

          {isToday ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add events"
              onPress={() => {
                // The day sheet closes first, then the add popup opens on top of the calendar.
                setSheetOpen(false);
                setTimeout(() => setAddOpen(true), 300);
              }}
              style={styles.addButton}>
              <Ionicons name="add" size={18} color={colors.bg} />
              <Text style={styles.addButtonText}>Add events</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </BottomSheet>

      <BottomSheet visible={addOpen} onClose={() => setAddOpen(false)} dragHandleOnly>
        <View style={styles.sheetHead}>
          <View style={styles.sheetText}>
            <Text style={styles.sheetTitle}>Add events</Text>
          </View>
        </View>
        {ADD_EVENTS.map((item) => (
          <Pressable key={item.route} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => openAdd(item.route)} style={styles.entry}>
            <Ionicons name={item.icon} size={20} color={colors.accent} />
            <View style={styles.entryText}>
              <Text style={styles.entryTitle}>{item.label}</Text>
              <Text style={styles.quiet}>{item.hint}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </BottomSheet>

    </View>
  );
}

const createStyles = (colors: FormColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: 20, gap: 16 },
    bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    barTitle: { flex: 1, fontFamily: 'Poppins_600SemiBold', fontSize: 22, color: colors.text },
    round: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: 23, marginTop: 16, backgroundColor: colors.accent },
    addButtonText: { fontFamily: 'Poppins_600SemiBold', fontSize: 15, color: colors.bg },
    todayBtn: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
    todayText: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.accent },
    monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    monthText: { flex: 1, gap: 2 },
    monthTitle: { fontFamily: 'Poppins_600SemiBold', fontSize: 20, color: colors.text },
    monthCount: { fontFamily: 'Poppins_400Regular', fontSize: 13, color: colors.muted },
    monthNav: { flexDirection: 'row', gap: 8 },
    chips: { gap: 8, paddingHorizontal: 2 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingLeft: 10, paddingRight: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { borderColor: colors.accent },
    chipText: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.muted },
    chipTextOn: { color: colors.accent },
    box: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
    boxOff: { borderColor: colors.muted, backgroundColor: 'transparent' },
    card: { borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, padding: 10 },
    weekRow: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', fontFamily: 'Poppins_500Medium', fontSize: 12, color: colors.muted, paddingBottom: 8 },
    cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14, margin: 2, borderWidth: 1.5, borderColor: 'transparent' },
    cellSelected: { backgroundColor: colors.accent },
    cellToday: { borderColor: colors.accent },
    cellFuture: { opacity: 0.35 },
    dayNumber: { fontFamily: 'Poppins_400Regular', fontSize: 15, color: colors.text },
    dayNumberSelected: { fontFamily: 'Poppins_600SemiBold', color: colors.bg },
    dayNumberToday: { fontFamily: 'Poppins_600SemiBold', color: colors.accent },
    dot: { width: 5, height: 5, borderRadius: 3 },
    dots: { flexDirection: 'row', gap: 3, marginTop: 4, minHeight: 6 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 4 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendText: { fontFamily: 'Poppins_400Regular', fontSize: 12, color: colors.muted },
    notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
    noticeText: { flex: 1, fontFamily: 'Poppins_400Regular', fontSize: 13, color: colors.muted },
    sheetHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
    sheetText: { flex: 1, gap: 2 },
    sheetTitle: { fontFamily: 'Poppins_600SemiBold', fontSize: 17, color: colors.text },
    sheetMeta: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.accent },
    sheetList: { maxHeight: 420 },
    sheetListContent: { paddingBottom: 4 },
    quiet: { fontFamily: 'Poppins_400Regular', fontSize: 13, lineHeight: 19, color: colors.muted },
    centered: { textAlign: 'center' },
    emptyCard: { alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 8 },
    emptyTitle: { fontFamily: 'Poppins_500Medium', fontSize: 15, color: colors.text },
    // A plain list row, divided by a hairline. The kind's name in its colour is the cue; there is no bar or card.
    entry: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 56,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    entryText: { flex: 1, gap: 1 },
    entryKind: { fontFamily: 'Poppins_500Medium', fontSize: 12 },
    entryTitle: { fontFamily: 'Poppins_400Regular', fontSize: 15, color: colors.text },
  });
