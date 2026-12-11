import './fit-me.css';

import { Ionicons } from '@expo/vector-icons';

import { useFocusEffect, useRouter, type Href } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { ActivityIndicator, Dimensions, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tapConfirm, tapSelection } from '@shared/lib';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Font } from '@shared/ui/theme';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';


import { checkVoiceInstalled, getVoiceState, readAloud, subscribeVoice } from '../model/read-aloud';
import { fetchTimetableDay, saveDayCompletion, useClearTimetable, useExerciseDetail, useExerciseSuggestions, useTimetableDay, useTimetableWeek, type ExerciseLog, type ExerciseSuggestion, type TimetableDay, type TimetableExercise } from '../model/timetable-api';
import { ExercisePicture } from './exercise-picture';
import { FIT_ME_RADIUS, FIT_ME_SPACE, FIT_ME_TOKENS, type FitMeTokens } from './fit-me.tokens';
import { Celebration, playCelebrationSound } from './celebration';
import { VoiceModelSheet } from './voice-model-sheet';
import { clearAllWeekProgress, useWeekProgress } from '../model/day-progress';

// The plan of one exercise as text: sets, hold or reps, rest, and about how long it takes. Null when there is nothing to show.
function planSummary(sets: number | null, reps: string | null, restSeconds: number | null, isStretch: boolean): string | null {
  if (!sets && !reps && !restSeconds) return null;
  const totalSets = sets && sets > 0 ? sets : 3;
  const repCount = reps ? Number((reps.match(/d+/g) ?? []).slice(-1)[0] ?? 10) : 10;
  const work = isStretch ? 30 : Math.max(20, repCount * 3);
  const rest = restSeconds && restSeconds > 0 ? restSeconds : 30;
  const minutes = Math.max(1, Math.round((totalSets * work + (totalSets - 1) * rest) / 60));
  const middle = isStretch ? `hold ${work} s` : reps ? `${reps} reps` : null;
  return [`${totalSets} ${totalSets === 1 ? 'set' : 'sets'}`, middle, `${rest} s rest`, `about ${minutes} min`].filter(Boolean).join(' · ');
}

// The sound played when every exercise of the day is done.
// The applause played for one second straight after the confetti sound.

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// The filter chips. Each one narrows the exercises of the day chosen in the strip.
type Filter = 'all' | 'strength' | 'stretch';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'strength', label: 'Strength' },
  { key: 'stretch', label: 'Stretch' },
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The seven dates from a start day (yyyy-mm-dd). Without one, the current Monday-based week.
export function datesFrom(startsOn: string | null): Date[] {
  if (!startsOn) return getCurrentWeekDates();
  const [y, m, d] = startsOn.split('-').map(Number);
  return Array.from({ length: 7 }, (_, i) => new Date(y, m - 1, d + i));
}

// Computes the Monday–Sunday calendar dates for the current week so the day strip shows real dates.
function getCurrentWeekDates(): Date[] {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
}

function formatMuscle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Beginner';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

// A solid layer that always fills its parent (the SVG gradient did not fill the full width on Android).
function BlushCanvas({ tokens }: { tokens: FitMeTokens }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tokens.canvasMid }]} />;
}

// A dark layer over the photo so the text stays readable. A solid layer, so it fills the card on Android.
function CardScrim({ tokens }: { tokens: FitMeTokens }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tokens.scrimMid }]} />;
}

// Fit me: a weekly timetable chosen from the BMI band in the saved profile, with exercise photo cards and safety notes.
// Nothing is saved here. The BMI comes from the profile the person already has, and the plan is general information.
export function FitMeScreen() {
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const timetable = useTimetableWeek();
  // The seven days run from the day the timetable was made; without one, the current Monday-based week is shown.
  const weekDates = useMemo(() => datesFrom(timetable.data?.starts_on ?? null), [timetable.data?.starts_on]);
  // The week is saved on this phone by the week start (Monday), so each week keeps its own progress.
  const progress = useWeekProgress(weekDates[0].toISOString().slice(0, 10));

  // Today's day is selected to start with (Monday is the first day of the week).
  const today0 = new Date();
  const todayIndex = Math.max(0, weekDates.findIndex((d) => d.getFullYear() === today0.getFullYear() && d.getMonth() === today0.getMonth() && d.getDate() === today0.getDate()));
  const [dayIndex, setDayIndex] = useState(todayIndex);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<{ exercise: TimetableExercise; day: TimetableDay; suggested?: boolean } | null>(null);
  const [showSheetSafety, setShowSheetSafety] = useState(false);
  const [burst, setBurst] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  // The state of the day's Sync to cloud button.
  const [cloudState, setCloudState] = useState<'idle' | 'saving' | 'saved' | 'nothing' | 'missing' | 'failed'>('idle');
  // The sets and reps asked for when an exercise is ticked, before it is marked done.
  const [logging, setLogging] = useState<{ name: string; dayName: string | undefined; sets: string; reps: string; done?: boolean } | null>(null);
  const back = () => goBackOr(router, '/(app)/(tabs)/dashboard' as Href);

  const data = timetable.data;
  const bmi = data?.bmi ?? null;
  const band = data?.band ?? null;
  const bandLabel = data?.band_label ?? null;
  const week = data?.days ?? null;

  const disclaimer = data?.disclaimer ?? 'This is general information, not a personal plan or medical advice.';

  const day = week?.[dayIndex] ?? null;
  const dayDetail = useTimetableDay(day?.day ?? null);
  const dayExercises = dayDetail.data?.exercises ?? [];
  const filterCounts: Record<Filter, number> = {
    all: dayExercises.length,
    strength: dayExercises.filter((e) => e.source === 'free-exercise-db').length,
    stretch: dayExercises.filter((e) => e.source === 'repdb').length,
  };
  const shown = dayExercises.filter(
    (e) => filter === 'all' || (filter === 'strength' ? e.source === 'free-exercise-db' : e.source === 'repdb'),
  );

  // An exercise on a day is keyed by the day and its name, so the same exercise on two days is two entries.
  const keyFor = (name: string, dayName: string | undefined) => `${dayName ?? ''}|${name}`;
  const dayTotal = dayExercises.length;
  // A day is all done when every exercise it has (remembered from when it was opened) is marked done.
  const dayAllDone = (dayName: string) => {
    const total = week?.find((d) => d.day === dayName)?.exercise_count ?? progress.totals[dayName];
    if (!total) return false;
    return progress.done.filter((key) => key.startsWith(`${dayName}|`)).length >= total;
  };
  // The week is finished when every day is done (a rest day counts as done). Then the timetable and its logs are cleared,
  // and the ticks on this phone go with them, so the person creates a new timetable.
  const clearTimetable = useClearTimetable();
  const weekFinished = !!week && week.length === 7 && week.every((d) => d.kind === 'rest' || dayAllDone(d.day));
  useEffect(() => {
    if (!weekFinished || clearTimetable.isPending) return;
    clearTimetable.mutate(undefined, { onSuccess: () => void clearAllWeekProgress().catch(() => undefined) });
    // Runs when the week becomes finished, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekFinished]);
  // Remember this day's exercise count when it is opened (one request, only for the day on screen).
  useEffect(() => {
    if (dayDetail.data && day && dayDetail.data.day === day.day) progress.recordDayTotal(day.day, dayDetail.data.exercises.length);
  }, [dayDetail.data, day, progress]);
  const dayDone = dayExercises.filter((e) => progress.done.includes(keyFor(e.name, day?.day))).length;
  // Once every exercise of the day is done, the ticks lock: nothing can be taken back.
  const dayComplete = dayTotal > 0 && dayDone === dayTotal;
  const activeDate = weekDates[dayIndex] ?? new Date();
  const monthLabel = `${MONTHS[activeDate.getMonth()]}, ${activeDate.getFullYear()}`;

  // An exercise on a day is keyed by the day and its name, so the same exercise on two days is two entries.
  // Marks an exercise done. When it is the last one of the day, the day is celebrated.
  // Sends the day's done exercises to the server after a tick changes, so the record is kept. A failure keeps the tick on the phone.
  // The sets and reps saved on this phone for the given exercise ids of a day. The ticked exercise uses the values just entered.
  const logsFor = (dayName: string, ids: string[], ticked?: { exercise_id: string; sets_done: number | null; reps_done: number | null }): ExerciseLog[] => {
    const out: ExerciseLog[] = [];
    for (const id of ids) {
      const exercise = dayExercises.find((e) => e.exercise_id === id);
      const saved = exercise ? progress.logs[keyFor(exercise.name, dayName)] : undefined;
      const values = ticked && ticked.exercise_id === id ? ticked : saved;
      if (values) out.push({ exercise_id: id, sets_done: values.sets_done, reps_done: values.reps_done });
    }
    return out;
  };
  const syncDay = (name: string, dayName: string | undefined, nowDone: boolean, values?: { sets_done: number | null; reps_done: number | null }) => {
    if (!dayName) return;
    const ids = dayExercises
      .filter((e) => (e.name === name ? nowDone : progress.done.includes(keyFor(e.name, dayName))))
      .map((e) => e.exercise_id)
      .filter((id): id is string => !!id);
    const exerciseId = dayExercises.find((e) => e.name === name)?.exercise_id ?? null;
    const logs = logsFor(dayName, ids, nowDone && values && exerciseId ? { exercise_id: exerciseId, ...values } : undefined);
    void saveDayCompletion(dayName, ids, logs).then(() => setSaveError(null)).catch(() => setSaveError(SAVE_ERROR_MESSAGE));
  };

  // Each time the screen is shown, every day of the week that has ticks on this phone is sent to the server, with the sets and reps saved for it.
  // The record is read from the phone, so days that were never opened are synced too. A day with no ticks is not sent, so an empty phone
  // never clears the record on the server. A failure shows the message above.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const weekKey = weekDates[0].toISOString().slice(0, 10);
      AsyncStorage.getItem(`fit-me.progress.${weekKey}`)
        .then(async (raw) => {
          if (!raw || !active) return;
          const saved = JSON.parse(raw) as { done?: string[]; logs?: Record<string, { sets_done: number | null; reps_done: number | null }> };
          const done = saved.done ?? [];
          const dayNames = [...new Set(done.map((key) => key.split('|')[0]))];
          for (const dayName of dayNames) {
            const detail = await fetchTimetableDay(dayName);
            if (!active) return;
            const ids: string[] = [];
            const logs: ExerciseLog[] = [];
            for (const exercise of detail.exercises) {
              const key = `${dayName}|${exercise.name}`;
              if (!exercise.exercise_id || !done.includes(key)) continue;
              ids.push(exercise.exercise_id);
              const values = saved.logs?.[key];
              if (values) logs.push({ exercise_id: exercise.exercise_id, sets_done: values.sets_done, reps_done: values.reps_done });
            }
            if (ids.length > 0) await saveDayCompletion(dayName, ids, logs);
          }
          if (active) setSaveError(null);
        })
        .catch(() => {
          if (active) setSaveError(SAVE_ERROR_MESSAGE);
        });
      return () => {
        active = false;
      };
    }, [weekDates]),
  );
  // Sends the day's done exercises, with the sets and reps saved on this phone, when the person taps Sync to cloud.
  const cloudSync = async (dayName: string) => {
    setCloudState('saving');
    try {
      const detail = dayDetail.data?.day === dayName ? dayDetail.data : await fetchTimetableDay(dayName);
      const ids: string[] = [];
      const logs: ExerciseLog[] = [];
      for (const exercise of detail.exercises) {
        const key = keyFor(exercise.name, dayName);
        if (!exercise.exercise_id || !progress.done.includes(key)) continue;
        ids.push(exercise.exercise_id);
        const values = progress.logs[key];
        if (values) logs.push({ exercise_id: exercise.exercise_id, sets_done: values.sets_done, reps_done: values.reps_done });
      }
      // A done exercise with no sets and reps yet asks for them first, so the cloud never gets an empty entry for it.
      const missing = detail.exercises.filter((e) => !!e.exercise_id && progress.done.includes(keyFor(e.name, dayName)) && !progress.logs[keyFor(e.name, dayName)]);
      if (missing.length > 0) {
        const first = missing[0];
        setCloudState('missing');
        setLogging({ name: first.name, dayName, sets: first.sets ? String(first.sets) : '', reps: firstNumber(first.reps), done: true });
        return;
      }
      if (ids.length === 0) {
        setCloudState('nothing');
        return;
      }
      await saveDayCompletion(dayName, ids, logs);
      setSaveError(null);
      setCloudState('saved');
    } catch {
      setCloudState('failed');
      setSaveError(SAVE_ERROR_MESSAGE);
    }
  };

  const markDone = (name: string, dayName: string | undefined) => {
    const key = keyFor(name, dayName);
    if (progress.done.includes(key)) {
      // A done exercise opens its sets and reps, so they can be changed, or the tick taken back. This works on a complete day too.
      tapSelection();
      const exercise = dayExercises.find((e) => e.name === name);
      const saved = progress.logs[key];
      setLogging({
        name,
        dayName,
        sets: saved ? String(saved.sets_done ?? '') : exercise?.sets ? String(exercise.sets) : '',
        reps: saved ? String(saved.reps_done ?? '') : firstNumber(exercise?.reps ?? null),
        done: true,
      });
      return;
    }
    if (dayComplete) return;
    // A tick first asks how many sets and reps were done; the exercise is marked once that is confirmed.
    const exercise = dayExercises.find((e) => e.name === name);
    setOpen(null);
    setLogging({ name, dayName, sets: exercise?.sets ? String(exercise.sets) : '', reps: firstNumber(exercise?.reps ?? null) });
  };

  // Marks an exercise done with its sets and reps, and celebrates when it is the last one of the day.
  const completeTick = (name: string, dayName: string | undefined, values: { sets_done: number | null; reps_done: number | null }) => {
    const othersDone = dayExercises.filter((e) => e.name !== name).every((e) => progress.done.includes(keyFor(e.name, dayName)));
    tapConfirm();
    progress.setLog(keyFor(name, dayName), values);
    progress.toggleDone(keyFor(name, dayName));
    syncDay(name, dayName, true, values);
    if (othersDone && dayExercises.length > 0) {
      setBurst((count) => count + 1);
      playCelebrationSound();
    }
  };

  function confirmLogging() {
    if (!logging) return;
    const { name, dayName, sets, reps, done } = logging;
    setLogging(null);
    const values = { sets_done: toCount(sets), reps_done: toCount(reps) };
    if (done) {
      // Already done: only the sets and reps change.
      progress.setLog(keyFor(name, dayName), values);
      syncDay(name, dayName, true, values);
      return;
    }
    completeTick(name, dayName, values);
  }

  // Takes the tick back from a done exercise.
  function unmarkLogging() {
    if (!logging) return;
    const { name, dayName } = logging;
    setLogging(null);
    tapSelection();
    progress.toggleDone(keyFor(name, dayName));
    syncDay(name, dayName, false);
  }

  const openExercise = (exercise: TimetableExercise, targetDay: TimetableDay) => {
    tapSelection();
    setShowSheetSafety(false);
    setOpen({ exercise, day: targetDay });
  };

  // All pictures and steps of the opened exercise, fetched on open.
  const detail = useExerciseDetail(open?.exercise.exercise_id ?? null);
  // The pictures come from the detail when it has loaded, and from the day list before that, so the sheet opens at once.
  // Built once per exercise (not on every render), so each picture is requested once and then served from the image cache while the loop plays.
  const openedExercise = open?.exercise ?? null;
  const pictureSlots = useMemo(
    () => detail.data?.images?.map((image) => image.slot) ?? openedExercise?.image_slots ?? [],
    [detail.data, openedExercise],
  );
  const openPictures = useMemo(() => {
    const id = openedExercise?.exercise_id;
    return id ? pictureSlots.map((slot) => ({ exerciseId: id, slot })) : [];
  }, [pictureSlots, openedExercise]);
  // The pictures play in a loop, one after another, with a fade between them.
  const [picIndex, setPicIndex] = useState(0);
  useEffect(() => {
    if (openPictures.length < 2) return;
    const timer = setInterval(() => setPicIndex((i) => (i + 1) % openPictures.length), 1500);
    return () => clearInterval(timer);
  }, [openPictures.length]);
  const isOpenAdded = open ? progress.added.includes(keyFor(open.exercise.name, open.day.day)) : false;
  const isOpenDone = open ? progress.done.includes(keyFor(open.exercise.name, open.day.day)) : false;

  // The steps of the opened exercise, read aloud one after another by the single mic. The step being read is highlighted.
  // The exercise's own steps (from its record) when they are loaded; otherwise the steps of the day list; otherwise the day's note.
  const ownSteps = detail.data?.instructions?.length ? detail.data.instructions : (open?.exercise.instructions ?? []);
  const sheetSteps = open ? (ownSteps.length > 0 ? ownSteps : [open.day.note]) : [];
  // Which step is being read, and for which exercise, so a step never stays highlighted in another exercise.
  const openKey = open ? `${open.day.day}-${open.exercise.name}` : null;
  const [speaking, setSpeaking] = useState<{ key: string; index: number } | null>(null);
  const speakingStep = speaking !== null && speaking.key === openKey ? speaking.index : null;
  // True from the mic tap until the first step is playing.
  const [loadingVoice, setLoadingVoice] = useState(false);
  // The voice download state (shared, so it keeps going while the drawer is closed) and the drawer for it.
  const voice = useSyncExternalStore(subscribeVoice, getVoiceState, getVoiceState);
  // A voice downloaded in an earlier visit shows as ready from the start.
  useEffect(() => {
    void checkVoiceInstalled();
  }, []);
  const [voiceSheetOpen, setVoiceSheetOpen] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const stopReading = () => {
    stopRef.current?.();
    stopRef.current = null;
  };

  const startReading = (key: string, steps: string[]) => {
    stopReading();
    setVoiceNote(null);
    // The mic shows a loading state from the tap until the first step starts playing.
    setLoadingVoice(true);
    stopRef.current = readAloud(steps, {
      onStep: (index) => {
        setLoadingVoice(false);
        setSpeaking({ key, index });
      },
      onDone: () => {
        setLoadingVoice(false);
        setSpeaking(null);
      },
      onError: (message) => {
        setLoadingVoice(false);
        setVoiceNote(message);
      },
    });
  };

  // Reading stops when the sheet closes, another exercise opens, or the screen leaves. The highlight follows the key.
  useEffect(() => () => stopReading(), [open]);

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <BlushCanvas tokens={t} />

      <View style={styles.bar}>
        <View style={styles.barLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            onPress={back}
            style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
            <Ionicons name="chevron-back" size={20} color={t.ink} />
          </Pressable>
          <Text style={styles.screenTitle}>Timetable</Text>
        </View>

        <View style={styles.barActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voice model settings"
            hitSlop={8}
            onPress={() => {
              tapSelection();
              router.push('/(app)/fit-me/voice-settings' as Href);
            }}
            style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
            <Ionicons name="settings-outline" size={19} color={t.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to today"
            hitSlop={8}
            onPress={() => {
              tapSelection();
              setDayIndex(todayIndex);
            }}
            style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
            <Ionicons name="today-outline" size={19} color={t.ink} />
            {progress.added.length > 0 ? <View style={styles.badgeDot} /> : null}
          </Pressable>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 36 }]}
        showsVerticalScrollIndicator={false}>
        {timetable.isPending ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="small" color={t.accent} />
            <Text style={styles.cardHeading}>Loading your weekly plan</Text>
            <Text style={styles.cardBody}>Fetching exercises matched to your saved profile.</Text>
          </View>
        ) : timetable.isError ? (
          <View style={styles.surfaceCard}>
            <Text style={styles.cardHeading}>Could not load your weekly plan</Text>
            <Text style={styles.cardBody}>
              Check your connection and try again to view this week&apos;s exercises.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void timetable.refetch()}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}>
              <Text style={styles.primaryBtnText}>Try again</Text>
            </Pressable>
          </View>
        ) : data?.goal === null && bmi !== null ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="calendar-outline" size={26} color={t.accent} />
            </View>
            <Text style={styles.emptyTitle}>No timetable yet</Text>
            <Text style={styles.emptyBody}>Choose a goal, and a timetable is built for you from your BMI.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/fit-me' as Href)} style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}>
              <Text style={styles.primaryBtnText}>Choose a goal</Text>
            </Pressable>
          </View>
        ) : bmi === null || !week || !band || week.length === 0 ? (
          <View style={styles.surfaceCard}>
            <Text style={styles.cardHeading}>Add your height and weight</Text>
            <Text style={styles.cardBody}>
              Your week is built from your BMI, which needs the height and weight saved in your profile.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/onboarding/step-1')}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}>
              <Text style={styles.primaryBtnText}>Add height and weight</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Month and BMI header row, mirroring the calendar header in the schedule layout. */}
            <View style={styles.monthRow}>
              <Text style={styles.monthText}>{monthLabel}</Text>
              <View style={styles.bmiMetaRow}>
                <View style={styles.bmiPill}>
                  <Text style={styles.bmiPillNumber}>BMI {bmi.toFixed(1)}</Text>
                  {bandLabel ? <Text style={styles.bmiPillBand}>{bandLabel}</Text> : null}
                </View>
              </View>
            </View>

            {/* 7-day strip: pick a day of the week. */}
            <View style={styles.strip}>
              {DAYS.map((_, index) => {
                const label = WEEKDAY_SHORT[(weekDates[index] ?? new Date()).getDay()];
                const allDone = dayAllDone(week?.[index]?.day ?? '');
                const selected = index === dayIndex;
                const dateNum = weekDates[index]?.getDate() ?? index + 1;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityLabel={`${label} ${dateNum}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      tapSelection();
                      setDayIndex(index);
                    }}
                    style={({ pressed }) => [styles.dayPill, selected && styles.dayPillOn, pressed && styles.pressed]}>
                    <Text style={[styles.dayLabel, selected && styles.dayLabelOn]}>{label}</Text>
                    {allDone || week?.[index]?.kind === 'rest' ? (
                      <Ionicons name="checkmark-circle" size={20} color={selected ? t.inkSelectedFg : '#16A34A'} />
                    ) : (
                      <Text style={[styles.dayNumber, selected && styles.dayNumberOn]}>{dateNum}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Filter chips with real exercise counts for the chosen day. */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {FILTERS.map((f) => {
                const selected = f.key === filter;
                return (
                  <Pressable
                    key={f.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      tapSelection();
                      setFilter(f.key);
                    }}
                    style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && styles.pressed]}>
                    <Text style={[styles.chipLabel, selected && styles.chipLabelOn]}>{f.label}</Text>
                    <View style={[styles.countBadge, selected && styles.countBadgeOn]}>
                      <Text style={[styles.countText, selected && styles.countTextOn]}>{filterCounts[f.key]}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Compact day focus line directly on the canvas (no nested card). */}
            <View style={styles.dayFocusBlock}>
              <Text style={styles.dayFocusTitle}>
                {day?.day}, {day?.title}
              </Text>
              <Text style={styles.dayFocusNote}>{day?.note}</Text>
            </View>

            {saveError ? (
              <Pressable accessibilityRole="alert" onPress={() => setSaveError(null)} style={styles.saveError}>
                <Text style={styles.saveErrorText}>{saveError}</Text>
              </Pressable>
            ) : null}
            {dayTotal > 0 ? (
              <View style={styles.progressBlock}>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.round((dayDone / dayTotal) * 100)}%` }]} />
                </View>
                <Text style={styles.progressText}>{dayDone} of {dayTotal} done</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={cloudState === 'saving'}
                  onPress={() => void cloudSync(day?.day ?? '')}
                  style={styles.cloudButton}
                >
                  <Text style={styles.cloudButtonText}>{cloudState === 'saving' ? 'Syncing…' : 'Sync to cloud'}</Text>
                </Pressable>
                {cloudState === 'saved' ? <Text style={styles.cloudStatus}>Saved to cloud</Text> : null}
                {cloudState === 'nothing' ? <Text style={styles.cloudStatus}>Nothing ticked to save yet</Text> : null}
                {cloudState === 'missing' ? <Text style={styles.cloudStatus}>Add sets and reps for each done exercise, then sync</Text> : null}
              </View>
            ) : null}

            {/* Exercise cards for the chosen day, with the library picture when one exists. */}
            {dayDetail.isPending ? (
              <ActivityIndicator color={t.ink} style={{ marginVertical: 16 }} />
            ) : shown.length === 0 ? (
              <>
                {day?.kind === 'rest' ? (
                  <View style={styles.restCard}>
                    <View style={styles.restIcon}>
                      <Ionicons name="moon-outline" size={22} color={t.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardHeading}>{day.title}</Text>
                      <Text style={styles.cardBody}>{day.note}</Text>
                    </View>
                  </View>
                ) : null}
                {day ? (
                  <DaySuggestions
                    category={day.kind === 'strength' ? 'strength' : 'stretching'}
                    t={t}
                    onPick={(suggestion) =>
                      setOpen({
                        exercise: {
                          exercise_id: suggestion.id,
                          name: suggestion.name,
                          source: suggestion.source,
                          primary_muscles: suggestion.primary_muscles,
                          first_step: null,
                          image_slot: null,
                          image_slots: [],
                          instructions: [],
                          sets: null,
                          reps: null,
                          rest_seconds: null,
                        },
                        day,
                        suggested: true,
                      })
                    }
                  />
                ) : null}
              </>
            ) : (
              <>
              {shown.map((exercise) => {
                const cardKey = keyFor(exercise.name, day?.day);
                const isDone = progress.done.includes(cardKey);
                const isStretch = exercise.source === 'repdb';
                const secondaryTag = exercise.primary_muscles[0] ? formatMuscle(exercise.primary_muscles[0]) : null;
                return (
                  <View key={`${day?.day}-${exercise.name}`} style={styles.photoCard}>
                    {exercise.exercise_id && exercise.image_slot ? (
                      <ExercisePicture
                        exerciseId={exercise.exercise_id}
                        slot={exercise.image_slot}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        accessibilityLabel={exercise.name}
                      />
                    ) : null}
                    <CardScrim tokens={t} />

                    {/* The whole card opens the exercise. It sits under the text and the add button, which stay tappable on their own. */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${exercise.name}`}
                      onPress={() => day && openExercise(exercise, day)}
                      style={StyleSheet.absoluteFill}
                    />

                    <View style={styles.photoCardTop}>
                      <View style={[styles.categoryPill, isDone && styles.categoryPillAdded]}>
                        <Ionicons
                          name={isDone ? 'checkmark-done-circle' : isStretch ? 'body' : 'barbell'}
                          size={12}
                          color={t.onAccent}
                        />
                        <Text style={styles.categoryPillText}>
                          {isDone ? 'Done' : isStretch ? 'Stretch' : 'Strength'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.photoCardBottom}>
                      <View style={styles.photoCardText} pointerEvents="none">
                        <Text style={styles.photoCardTitle} numberOfLines={2}>
                          {exercise.name}
                        </Text>
                        <Text style={styles.photoCardSubtitle}>{day?.title}</Text>
                        <View style={styles.tagRow}>
                          <View style={styles.glassTag}>
                            <Text style={styles.glassTagText}>{secondaryTag}</Text>
                          </View>
                        </View>
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={isDone ? `Mark ${exercise.name} as not done` : `Mark ${exercise.name} as done`}
                        hitSlop={8}
                        disabled={dayComplete}
                        onPress={(e) => {
                          e.stopPropagation();
                          markDone(exercise.name, day?.day);
                        }}
                        style={({ pressed }) => [
                          styles.fabAdd,
                          isDone && styles.fabAdded,
                          dayComplete && styles.locked,
                          pressed && styles.pressed,
                        ]}>
                        <Ionicons name={isDone ? 'checkmark-done' : 'checkmark'} size={22} color={t.onAccent} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
              </>
            )}
            {shown.length > 0 && day ? (
              // Once every exercise of the day is done, the button shows as completed and cannot be started again.
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={dayComplete ? 'Exercise completed' : 'Start exercise'}
                accessibilityState={{ disabled: dayComplete }}
                disabled={dayComplete}
                onPress={() => router.push({ pathname: '/(app)/fit-me/workout', params: { day: day.day, session: String(Date.now()) } } as never)}
                style={({ pressed }) => [
                  { height: 60, borderRadius: 30, backgroundColor: dayComplete ? '#E8E0EC' : '#F54B64', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
                  pressed && !dayComplete && styles.pressed,
                ]}>
                <Text style={{ color: dayComplete ? '#665E70' : '#FFFFFF', fontFamily: Font.bold, fontSize: 18 }}>{dayComplete ? 'Completed' : 'Start exercise'}</Text>
              </Pressable>
            ) : null}

          </>
        )}

        <View style={styles.footerBlock}>
          <Text style={styles.footerText}>{disclaimer}</Text>
        </View>
      </ScrollView>

      {burst > 0 ? <Celebration key={burst} burstId={burst} /> : null}

      <BottomSheet visible={logging !== null} onClose={() => setLogging(null)} handleColor={t.handle}>
        {logging ? (
          <View style={styles.logSheet}>
            <Text style={styles.logTitle}>How did it go?</Text>
            <Text style={styles.logName}>{logging.name}</Text>
            <View style={styles.logRow}>
              <Text style={styles.logLabel}>Sets done</Text>
              <TextInput
                value={logging.sets}
                onChangeText={(text) => setLogging({ ...logging, sets: text.replace(/[^0-9]/g, '').slice(0, 3) })}
                keyboardType="number-pad"
                accessibilityLabel="Sets done"
                style={styles.logInput}
              />
            </View>
            <View style={styles.logRow}>
              <Text style={styles.logLabel}>Reps done</Text>
              <TextInput
                value={logging.reps}
                onChangeText={(text) => setLogging({ ...logging, reps: text.replace(/[^0-9]/g, '').slice(0, 4) })}
                keyboardType="number-pad"
                accessibilityLabel="Reps done"
                style={styles.logInput}
              />
            </View>
            <Pressable accessibilityRole="button" onPress={confirmLogging} style={styles.logDone}>
              <Text style={styles.logDoneText}>Done</Text>
            </Pressable>
            {logging.done ? (
              <Pressable accessibilityRole="button" onPress={unmarkLogging} style={styles.logSecondary}>
                <Text style={styles.logSecondaryText}>Mark as not done</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={open !== null}
        onClose={() => setOpen(null)}
        backgroundSlot={<BlushCanvas tokens={t} />}
        handleColor={t.handle}
        >
        {open ? (
          <ScrollView style={{ maxHeight: Dimensions.get('window').height * 0.78 }} showsVerticalScrollIndicator={false}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderText}>
                <Text style={styles.sheetTitle}>{open.exercise.name}</Text>
                <View style={styles.chipRow}>
                  {[detail.data?.body_part ? formatMuscle(detail.data.body_part) : null, detail.data?.equipment ? formatMuscle(detail.data.equipment) : null, detail.data?.is_bodyweight ? 'Bodyweight' : null]
                    .filter((label): label is string => Boolean(label))
                    .map((label) => (
                      <View key={label} style={styles.infoChip}>
                        <Text style={styles.infoChipText}>{label}</Text>
                      </View>
                    ))}
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close exercise details"
                hitSlop={8}
                onPress={() => setOpen(null)}
                style={({ pressed }) => [styles.sheetCloseBtn, pressed && styles.pressed]}>
                <Ionicons name="close" size={20} color={t.ink} />
              </Pressable>
            </View>

            {detail.data?.description ? <Text style={styles.sheetBodyMuted}>{detail.data.description}</Text> : null}

            {openPictures.length > 0 ? (
              <View style={[styles.sheetHeroWrap, { aspectRatio: 1, overflow: 'hidden' }]}>
                <ExercisePicture
                  exerciseId={openPictures[picIndex % openPictures.length].exerciseId}
                  slot={openPictures[picIndex % openPictures.length].slot}
                  transition={450}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  blurRadius={30}
                  cachePolicy="memory-disk"
                  accessibilityLabel={open?.exercise.name}
                />
                <ExercisePicture
                  exerciseId={openPictures[picIndex % openPictures.length].exerciseId}
                  slot={openPictures[picIndex % openPictures.length].slot}
                  transition={450}
                  style={StyleSheet.absoluteFill}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                  accessibilityLabel={open?.exercise.name}
                />
                {openPictures.length > 1 ? (
                  <View style={styles.dots}>
                    {openPictures.map((_, i) => (
                      <View key={`dot-${i}`} style={[styles.dot, i === picIndex % openPictures.length ? styles.dotOn : null]} />
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.sourceRow}>
              <View style={styles.sourceBadge}>
                <Ionicons
                  name={open.exercise.source === 'repdb' ? 'body-outline' : 'barbell-outline'}
                  size={22}
                  color={t.accent}
                />
              </View>
              <View style={styles.sourceInfo}>
                <Text style={styles.sourceCategory}>
                  {open.exercise.source === 'repdb' ? 'Stretch exercise' : 'Strength exercise'}
                </Text>
                {bandLabel ? <Text style={styles.sourceBand}>{bandLabel}</Text> : null}
              </View>
            </View>

            <View style={styles.metaList}>
              <View style={styles.metaRow}>
                <Ionicons name="time-outline" size={18} color={t.ink} />
                <Text style={styles.metaText}>{open.day.title}</Text>
              </View>
              <View style={styles.metaRow}>
                <Ionicons name="location-outline" size={18} color={t.ink} />
                <Text style={styles.metaText}>
                  {(open.exercise.primary_muscles ?? []).length > 0
                    ? (open.exercise.primary_muscles ?? []).map(formatMuscle).join(', ')
                    : ''}
                </Text>
              </View>
            </View>

            {planSummary(open.exercise.sets, open.exercise.reps, open.exercise.rest_seconds, open.exercise.source === 'repdb') ? (
              <Text style={styles.sheetBodyMuted}>
                {planSummary(open.exercise.sets, open.exercise.reps, open.exercise.rest_seconds, open.exercise.source === 'repdb')}
              </Text>
            ) : null}

            <View style={styles.stepsHeader}>
              <Text style={styles.stepsLabel}>Steps</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={speakingStep !== null ? 'Stop reading steps' : 'Read steps aloud'}
                hitSlop={8}
                onPress={() => {
                  tapSelection();
                  if (speakingStep !== null || loadingVoice) {
                    stopReading();
                    setLoadingVoice(false);
                    return;
                  }
                  // A voice downloaded in an earlier visit is found in storage first; only a missing voice opens the drawer.
                  void (async () => {
                    if (getVoiceState().status !== 'ready') await checkVoiceInstalled();
                    if (getVoiceState().status === 'ready') startReading(openKey ?? '', sheetSteps);
                    else setVoiceSheetOpen(true);
                  })();
                }}
                style={({ pressed }) => [styles.sheetIconBtn, speakingStep !== null && styles.micOn, pressed && styles.pressed]}>
                {voice.status === 'downloading' || loadingVoice ? (
                  <ActivityIndicator size="small" color={t.ink} />
                ) : (
                  <Ionicons name={speakingStep !== null ? 'stop' : 'mic-outline'} size={18} color={speakingStep !== null ? t.onAccent : t.ink} />
                )}
              </Pressable>
            </View>
            {voiceNote ? <Text style={styles.cardBody}>{voiceNote}</Text> : null}

            {sheetSteps.map((step, i) => (
              <View key={`step-${i}`} style={[styles.stepBlock, speakingStep === i && styles.stepBlockOn]}>
                <Text style={[styles.sheetBody, speakingStep === i && styles.stepTextOn]}>{`${i + 1}. ${step}`}</Text>
              </View>
            ))}
                {(detail.data?.primary_muscles ?? []).length > 0 ? (
                  <View style={{ gap: 6, marginTop: 10 }}>
                    <Text style={{ color: '#1B1A1F', fontSize: 13, fontWeight: '700' }}>Primary muscle target</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {(detail.data?.primary_muscles ?? []).map((muscle) => (
                        <View key={`p-${muscle}`} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '#DCFCE7' }}>
                          <Text style={{ color: '#166534', fontSize: 12, fontWeight: '600' }}>{formatMuscle(muscle)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
                {(detail.data?.secondary_muscles ?? []).length > 0 ? (
                  <View style={{ gap: 6, marginTop: 10 }}>
                    <Text style={{ color: '#1B1A1F', fontSize: 13, fontWeight: '700' }}>Secondary muscle target</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {(detail.data?.secondary_muscles ?? []).map((muscle) => (
                        <View key={`s-${muscle}`} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '#FEF3C7' }}>
                          <Text style={{ color: '#92400E', fontSize: 12, fontWeight: '600' }}>{formatMuscle(muscle)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
            <Text style={styles.sheetBodyMuted}>
              {showSheetSafety
                ? 'Stop and rest if you feel chest pain, dizziness, or breathlessness that does not settle.'
                : open.exercise.first_step
                  ? open.day.note
                  : null}
            </Text>

            {open.suggested ? null : (
              <Pressable
                accessibilityRole="button"
                disabled={dayComplete}
                onPress={() => markDone(open.exercise.name, open.day.day)}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  isOpenAdded && styles.primaryBtnAdded,
                  pressed && styles.primaryBtnPressed,
                ]}>
                <Ionicons name={isOpenAdded ? 'checkmark' : 'add'} size={18} color={t.onAccent} />
                <Text style={styles.primaryBtnText}>
                  {isOpenDone ? 'Done, tap to undo' : 'Mark as done'}
                </Text>
              </Pressable>
  
            )}
          </View>
          </ScrollView>
        ) : null}
      </BottomSheet>

      <VoiceModelSheet
        visible={voiceSheetOpen}
        onClose={() => setVoiceSheetOpen(false)}
        onRead={() => startReading(openKey ?? '', sheetSteps)}
      />
    </View>
  );
}

// Shown when a tick could not be saved. The tick stays on the phone and is sent again the next time the day opens.
const SAVE_ERROR_MESSAGE = 'Your progress is kept on this phone, but it could not be saved. Sign in again, or check your connection.';

// The first number in a planned reps range such as "8-12", so the reps field starts with the planned count.
function firstNumber(text: string | null): string {
  const match = (text ?? '').match(/\d+/);
  return match ? match[0] : '';
}

// A count typed into the sheet, or null when it is empty.
function toCount(text: string): number | null {
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function makeStyles(t: FitMeTokens) {
  return StyleSheet.create({
    logSheet: { gap: 14, paddingHorizontal: 20, paddingVertical: 8 },
    saveError: { marginHorizontal: 16, marginBottom: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: t.accent, backgroundColor: '#FDE7EE' },
    saveErrorText: { color: t.ink, fontSize: 13 },
    cloudButton: { alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 16, height: 40, borderRadius: 20, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' },
    cloudButtonText: { color: t.onAccent, fontSize: 14, fontWeight: '700' },
    cloudStatus: { marginTop: 6, fontSize: 13, color: t.inkMuted },
    logTitle: { fontSize: 18, fontWeight: '700', color: t.ink },
    logName: { fontSize: 14, color: t.inkMuted },
    logRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    logLabel: { fontSize: 15, color: t.ink },
    logInput: { width: 96, height: 44, borderRadius: 12, borderWidth: 1, borderColor: t.borderSoft, paddingHorizontal: 12, fontSize: 16, color: t.ink, textAlign: 'center' },
    logDone: { height: 50, borderRadius: 25, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
    logDoneText: { color: t.onAccent, fontSize: 16, fontWeight: '700' },
    logSecondary: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    logSecondaryText: { color: t.inkMuted, fontSize: 15, fontWeight: '600' },
    screen: {
      flex: 1,
      backgroundColor: t.canvasMid,
    },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: FIT_ME_SPACE.lg,
      paddingBottom: FIT_ME_SPACE.sm,
    },
    barLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: FIT_ME_SPACE.sm,
    },
    barActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: FIT_ME_SPACE.xs,
    },
    roundBtn: {
      width: 40,
      height: 40,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    badgeDot: {
      position: 'absolute',
      top: 9,
      right: 9,
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: t.accent,
    },
    screenTitle: {
      fontFamily: Font.bold,
      fontSize: 27,
      lineHeight: 33,
      letterSpacing: -0.6,
      color: t.ink,
    },
    body: {
      paddingHorizontal: FIT_ME_SPACE.lg,
      paddingTop: FIT_ME_SPACE.xxs,
      gap: FIT_ME_SPACE.md,
    },
    changePlan: { alignSelf: 'center', paddingVertical: 8 },
    stateCard: {
      padding: FIT_ME_SPACE.xl,
      borderRadius: FIT_ME_RADIUS.card,
      backgroundColor: t.surfaceCard,
      borderWidth: 1,
      borderColor: t.borderSoft,
      alignItems: 'center',
      gap: FIT_ME_SPACE.xs,
    },
    monthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: FIT_ME_SPACE.xs,
    },
    monthText: {
      fontFamily: Font.medium,
      fontSize: 16,
      lineHeight: 22,
      color: t.ink,
    },
    bmiMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: FIT_ME_SPACE.xs,
    },
    bmiPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: FIT_ME_RADIUS.pill,
      backgroundColor: t.surfacePill,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    bmiPillNumber: {
      fontFamily: Font.semibold,
      fontSize: 12,
      lineHeight: 16,
      color: t.ink,
    },
    bmiPillBand: {
      fontFamily: Font.medium,
      fontSize: 12,
      lineHeight: 16,
      color: t.accent,
    },
    strip: {
      flexDirection: 'row',
      gap: 6,
    },
    dayPill: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: FIT_ME_RADIUS.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfacePill,
      borderWidth: 1,
      borderColor: t.borderSoft,
      gap: 2,
    },
    dayPillOn: {
      backgroundColor: t.inkSelectedBg,
      borderColor: t.inkSelectedBg,
    },
    dayLabel: {
      fontFamily: Font.medium,
      fontSize: 11.5,
      lineHeight: 15,
      color: t.inkMuted,
    },
    dayLabelOn: {
      color: t.inkSelectedFg,
      opacity: 0.85,
    },
    dayNumber: {
      fontFamily: Font.semibold,
      fontSize: 16,
      lineHeight: 21,
      color: t.ink,
    },
    dayNumberOn: {
      color: t.inkSelectedFg,
    },
    chips: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: FIT_ME_SPACE.xs,
      paddingVertical: 2,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      height: 38,
      paddingLeft: 14,
      paddingRight: 8,
      borderRadius: FIT_ME_RADIUS.pill,
      backgroundColor: '#FFFFFF',
      borderWidth: 1,
      borderColor: '#000000',
    },
    chipOn: {
      backgroundColor: '#000000',
      borderColor: '#000000',
    },
    chipLabel: {
      fontFamily: Font.medium,
      fontSize: 13.5,
      lineHeight: 18,
      color: '#000000',
    },
    chipLabelOn: {
      color: '#FFFFFF',
    },
    countBadge: {
      minWidth: 24,
      height: 24,
      paddingHorizontal: 7,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceCount,
    },
    countBadgeOn: {
      backgroundColor: t.surfaceCountOnActive,
    },
    countText: {
      fontFamily: Font.semibold,
      fontSize: 11.5,
      lineHeight: 15,
      color: t.inkMuted,
    },
    countTextOn: {
      color: t.inkSelectedBg,
    },
    dayFocusBlock: {
      gap: 3,
      paddingHorizontal: 2,
    },
    dayFocusTitle: {
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.ink,
    },
    dayFocusNote: {
      fontFamily: Font.regular,
      fontSize: 13,
      lineHeight: 18,
      color: t.inkMuted,
    },
    restCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, backgroundColor: t.surfaceCard, borderWidth: 1, borderColor: t.borderSoft },
    restIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceButton },
    emptyBox: {
      padding: FIT_ME_SPACE.lg,
      borderRadius: FIT_ME_RADIUS.card,
      backgroundColor: t.surfaceCard,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    photoCard: {
      height: 208,
      borderRadius: FIT_ME_RADIUS.card,
      overflow: 'hidden',
      justifyContent: 'space-between',
      padding: FIT_ME_SPACE.md,
      backgroundColor: t.inkSelectedBg,
      shadowColor: t.shadow,
      shadowOpacity: 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    cardPressed: {
      opacity: 0.94,
      transform: [{ scale: 0.99 }],
    },
    photoCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    categoryPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: FIT_ME_RADIUS.pill,
      backgroundColor: t.accent,
    },
    categoryPillAdded: {
      backgroundColor: t.inkSelectedBg,
    },
    categoryPillText: {
      fontFamily: Font.semibold,
      fontSize: 12,
      lineHeight: 16,
      color: t.onAccent,
    },
    photoCardBottom: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: FIT_ME_SPACE.sm,
    },
    photoCardText: {
      flex: 1,
      gap: 4,
    },
    photoCardTitle: {
      fontFamily: Font.bold,
      fontSize: 21,
      lineHeight: 26,
      letterSpacing: -0.3,
      color: t.onPhoto,
    },
    photoCardSubtitle: {
      fontFamily: Font.regular,
      fontSize: 13,
      lineHeight: 18,
      color: t.onPhotoMuted,
    },
    tagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 4,
    },
    glassTag: {
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: FIT_ME_RADIUS.pill,
      backgroundColor: t.glassDark,
    },
    glassTagText: {
      fontFamily: Font.medium,
      fontSize: 11.5,
      lineHeight: 15,
      color: t.onPhoto,
    },
    fabAdd: {
      width: 44,
      height: 44,
      borderRadius: FIT_ME_RADIUS.pill,
      backgroundColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: t.shadow,
      shadowOpacity: 0.22,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
    fabAdded: {
      backgroundColor: t.inkSelectedBg,
    },
    surfaceCard: {
      padding: FIT_ME_SPACE.lg,
      borderRadius: FIT_ME_RADIUS.card,
      backgroundColor: t.surfaceCard,
      borderWidth: 1,
      borderColor: t.borderSoft,
      gap: FIT_ME_SPACE.xs,
    },
    cardHeading: {
      fontFamily: Font.semibold,
      fontSize: 16,
      lineHeight: 22,
      color: t.ink,
    },
    cardBody: {
      fontFamily: Font.regular,
      fontSize: 13.5,
      lineHeight: 20,
      color: t.inkMuted,
    },
    primaryBtn: {
      height: 52,
      borderRadius: FIT_ME_RADIUS.pill,
      backgroundColor: t.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: FIT_ME_SPACE.xs,
      paddingHorizontal: FIT_ME_SPACE.lg,
      marginTop: FIT_ME_SPACE.xs,
    },
    primaryBtnAdded: {
      backgroundColor: t.inkSelectedBg,
    },
    primaryBtnPressed: {
      backgroundColor: t.accentPressed,
      transform: [{ scale: 0.99 }],
    },
    primaryBtnText: {
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.onAccent,
    },
    footerBlock: {
      paddingTop: FIT_ME_SPACE.xs,
      gap: 4,
    },
    footerText: {
      fontFamily: Font.regular,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
      color: t.inkMuted,
    },
    sheet: {
      gap: FIT_ME_SPACE.md,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: FIT_ME_SPACE.sm,
    },
    sheetHeaderText: {
      flex: 1,
      gap: 2,
    },
    sheetTitle: {
      fontFamily: Font.bold,
      fontSize: 26,
      lineHeight: 32,
      letterSpacing: -0.4,
      color: t.ink,
    },
    sheetSubtitle: {
      fontFamily: Font.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: t.inkMuted,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
    infoChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: FIT_ME_RADIUS.pill, borderWidth: 1, borderColor: t.borderSoft, backgroundColor: t.surfaceButton },
    infoChipText: { fontFamily: Font.medium, fontSize: 12.5, lineHeight: 16, color: t.ink },
    sheetCloseBtn: {
      width: 40,
      height: 40,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 8 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#CFC8DC' },
    dotOn: { backgroundColor: '#1F6F3F', width: 16 },
    sheetHeroWrap: {
      borderRadius: FIT_ME_RADIUS.lg,
      overflow: 'hidden',
      backgroundColor: t.surfacePill,
    },
    sourceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: FIT_ME_SPACE.sm,
    },
    sourceBadge: {
      width: 46,
      height: 46,
      borderRadius: FIT_ME_RADIUS.sm,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    sourceInfo: {
      flex: 1,
      gap: 1,
    },
    sourceCategory: {
      fontFamily: Font.regular,
      fontSize: 12,
      lineHeight: 16,
      color: t.inkMuted,
    },
    sourceName: {
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.ink,
    },
    sourceBand: {
      fontFamily: Font.medium,
      fontSize: 12.5,
      lineHeight: 17,
      color: t.accent,
    },
    sheetIconBtn: {
      width: 42,
      height: 42,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    metaList: {
      gap: FIT_ME_SPACE.xs,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: FIT_ME_SPACE.sm,
    },
    metaText: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 20,
      color: t.ink,
    },
    sheetBody: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 21,
      color: t.ink,
    },
    sheetBodyMuted: {
      fontFamily: Font.regular,
      fontSize: 13,
      lineHeight: 19,
      color: t.inkMuted,
    },
    emptyCard: { alignItems: 'center', padding: FIT_ME_SPACE.xl, gap: FIT_ME_SPACE.sm, borderRadius: FIT_ME_RADIUS.card, backgroundColor: t.surfaceCard, borderWidth: 1, borderColor: t.borderSoft },
    emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceButton, marginBottom: 4 },
    emptyTitle: { fontFamily: Font.bold, fontSize: 19, lineHeight: 24, color: t.ink, textAlign: 'center' },
    emptyBody: { fontFamily: Font.regular, fontSize: 14, lineHeight: 21, color: t.inkMuted, textAlign: 'center' },
    progressBlock: { gap: 6 },
    locked: { opacity: 0.5 },
    progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surfaceButton },
    progressFill: { height: 8, borderRadius: 4, backgroundColor: t.accent },
    progressText: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    // The Steps label and its steps sit close together, as one group.
    stepsGroup: {
      gap: 2,
    },
    stepsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: FIT_ME_SPACE.xs,
    },
    stepsLabel: {
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.ink,
    },
    micOn: {
      backgroundColor: t.accent,
      borderColor: t.accent,
    },
    stepBlock: {
      padding: 8,
      borderRadius: 12,
      backgroundColor: 'transparent',
    },
    stepBlockOn: {
      backgroundColor: 'rgba(245, 75, 100, 0.16)',
    },
    stepTextOn: {
      fontFamily: Font.semibold,
      color: t.ink,
    },
    pressed: {
      opacity: 0.78,
    },
  });
}

// Exercises from the library for a day with none planned. Tapping one opens its details.
function DaySuggestions({ category, onPick, t }: { category: string; onPick: (suggestion: ExerciseSuggestion) => void; t: FitMeTokens }) {
  const suggestions = useExerciseSuggestions(category);
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: t.inkMuted, fontSize: 13, fontWeight: '700' }}>Suggested exercises</Text>
      {suggestions.isPending ? <ActivityIndicator color={t.accent} /> : null}
      {suggestions.data?.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => onPick(item)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            borderRadius: 18,
            backgroundColor: t.surfaceCard,
            borderWidth: 1,
            borderColor: t.borderSoft,
            opacity: pressed ? 0.85 : 1,
          })}>
          {(() => {
            return item.image_slot ? (
              <ExercisePicture
                exerciseId={item.id}
                slot={item.image_slot}
                style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: 'transparent' }}
                contentFit="cover"
                accessibilityLabel={item.name}
              />
            ) : (
              <View style={{ width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDE7EE' }}>
                <Text style={{ color: '#F54B64', fontSize: 16, fontWeight: '800' }}>{item.name.slice(0, 1).toUpperCase()}</Text>
              </View>
            );
          })()}
          <View style={{ flex: 1, gap: 4, backgroundColor: 'transparent' }}>
            <Text style={{ color: t.ink, fontSize: 15, fontWeight: '700' }}>{item.name}</Text>
            <Text style={{ color: t.inkMuted, fontSize: 12 }}>{item.primary_muscles.map(formatMuscle).join(', ')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.inkMuted} />
        </Pressable>
      ))}
    </View>
  );
}
