import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { Font } from '@shared/ui/theme';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { useWeekProgress } from '../model/day-progress';
import { saveDayCompletion, useExerciseDetail, useTimetableDay, useTimetableWeek, type TimetableExercise } from '../model/timetable-api';
import { Celebration } from './celebration';
import { datesFrom } from './fit-me-screen';
import { getVoiceState, readAloud } from '../model/read-aloud';
import { WORKOUT_TRACKS, getMusicChoice, loadMusicChoice, saveMusicChoice, trackSource, type MusicChoice } from '../model/workout-music';
import { ExercisePicture } from './exercise-picture';
import { FIT_ME_RADIUS, FIT_ME_SPACE, FIT_ME_TOKENS, type FitMeTokens } from './fit-me.tokens';
import { PinkSwitch } from './pink-switch';

// One step of the workout: the ready countdown, a set of an exercise, or a rest.
type Step =
  | { kind: 'ready'; seconds: number }
  | { kind: 'work'; exercise: TimetableExercise; setNo: number; setsTotal: number; seconds: number | null; index: number; total: number }
  | { kind: 'rest'; seconds: number; next: string };

const READY_SECONDS = 10;
// The music volume while an exercise name is read aloud (1 is full).
const MUSIC_DUCK_VOLUME = 0.2;
// Seconds the complete screen waits for Finish before it finishes the workout by itself.
const AUTO_FINISH_SECONDS = 3;
const STRETCH_HOLD_SECONDS = 30;

// The steps in order: 10 seconds to get ready, then each exercise not yet done, set by set, with a rest between the sets and between exercises.
// An exercise already done on the phone for this day is left out.
function buildSteps(exercises: TimetableExercise[], doneKeys: Set<string>, day: string): Step[] {
  const steps: Step[] = [{ kind: 'ready', seconds: READY_SECONDS }];
  const pending = exercises
    .map((exercise, index) => ({ exercise, index }))
    // Only exercises not done on this phone and not yet saved on the server.
    .filter(({ exercise }) => !doneKeys.has(`${day}|${exercise.name}`) && !exercise.saved_to_cloud);
  pending.forEach(({ exercise, index }, position) => {
    const setsTotal = exercise.sets && exercise.sets > 0 ? exercise.sets : 3;
    const rest = exercise.rest_seconds && exercise.rest_seconds > 0 ? exercise.rest_seconds : 30;
    const isStretch = exercise.source === 'repdb';
    for (let setNo = 1; setNo <= setsTotal; setNo++) {
      steps.push({
        kind: 'work',
        exercise,
        setNo,
        setsTotal,
        seconds: isStretch ? STRETCH_HOLD_SECONDS : null,
        index,
        total: exercises.length,
      });
      if (setNo < setsTotal) steps.push({ kind: 'rest', seconds: rest, next: `${exercise.name}, set ${setNo + 1}` });
    }
    if (position < pending.length - 1) {
      steps.push({ kind: 'rest', seconds: rest, next: pending[position + 1].exercise.name });
    }
  });
  return steps;
}

// The Fit me tokens for the current scheme, with the styles built from them, the same way the week screen does it.
function useWorkoutTheme() {
  const scheme = useResolvedScheme();
  return useMemo(() => {
    const t = FIT_ME_TOKENS[scheme];
    return { t, s: makeStyles(t) };
  }, [scheme]);
}

export function WorkoutPlayerScreen() {
  const { t, s } = useWorkoutTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The session id is new each time Start exercise is pressed, so every start begins at the first step.
  const { day, session } = useLocalSearchParams<{ day: string; session?: string }>();
  const dayDetail = useTimetableDay(day ?? null);
  const queryClient = useQueryClient();
  // Saves the day's done exercises, then refreshes the timetable so the week and day cards show the server's state.
  const saveCompletion = (dayName: string, ids: string[]) =>
    saveDayCompletion(dayName, ids)
      .then(() => void queryClient.invalidateQueries({ queryKey: ['timetable'] }))
      .catch(() => undefined);
  const exercises = useMemo(() => dayDetail.data?.exercises ?? [], [dayDetail.data]);
  // The week's progress is the same record the week screen shows, so finishing here ticks the day there too.
  const week = useTimetableWeek();
  // Marks one exercise done on the phone and sends the day's done exercises to the server, so the completion is kept.
  const completeExercise = (exercise: TimetableExercise) => {
    if (!day) return;
    const key = `${day}|${exercise.name}`;
    if (!progress.done.includes(key)) progress.toggleDone(key);
    // Exercises the server already holds stay in the list, so a save never removes them.
    const ids = exercises
      .filter((e) => e.name === exercise.name || e.saved_to_cloud || progress.done.includes(`${day}|${e.name}`))
      .map((e) => e.exercise_id)
      .filter((id): id is string => !!id);
    void saveCompletion(day, ids);
  };
  const weekKey = datesFrom(week.data?.starts_on ?? null)[0].toISOString().slice(0, 10);
  const progress = useWeekProgress(weekKey);
  // The keys ("day|name") of the exercises already done when this session started. Set once per session, so the steps do not shift
  // when an exercise gets marked done during the workout. Null until it has been read from the phone.
  const [sessionDone, setSessionDone] = useState<Set<string> | null>(null);
  const steps = useMemo(() => (sessionDone ? buildSteps(exercises, sessionDone, day ?? '') : []), [exercises, sessionDone, day]);

  const [stepIndex, setStepIndex] = useState(0);
  const [remaining, setRemaining] = useState(READY_SECONDS);
  const [running, setRunning] = useState(true);
  const [infoOpen, setInfoOpen] = useState(false);
  // Seconds left before the workout finishes by itself once it is complete.
  const [autoFinishIn, setAutoFinishIn] = useState(AUTO_FINISH_SECONDS);
  // The info sheet can read the exercise aloud with the downloaded voice.
  const [reading, setReading] = useState(false);
  const [readMessage, setReadMessage] = useState<string | null>(null);
  const readCancelRef = useRef<(() => void) | null>(null);
  // The music drawer: the track in use, the on/off switch, and whether the person stopped the music.
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicPaused, setMusicPaused] = useState(false);
  const [trackId, setTrackId] = useState(getMusicChoice().trackId);
  const [musicOn, setMusicOn] = useState(getMusicChoice().enabled);
  // Whether this workout screen is the one on show. Music plays only while it is, so leaving the screen stops it.
  const [screenFocused, setScreenFocused] = useState(false);
  // Bumped each time a player is made, so the play effect runs for the new player.
  const [playerVersion, setPlayerVersion] = useState(0);
  // The workout music: the chosen track, looping, while the workout runs. The setting in Fit me decides whether there is any music.
  const musicRef = useRef<AudioPlayer | null>(null);
  // The track the player was made for, so the player is only made again when the track changes.
  const loadedTrackRef = useRef<string | null>(null);
  // True while an exercise name is being spoken: the music is then turned down to MUSIC_DUCK_VOLUME.
  const speakingRef = useRef(false);

  // Applies the saved music choice. With music off there is no player at all; with music on, the player is made for the chosen track.
  // Playing and pausing is left to the effect below.
  // Stops the current player for good. Pause comes first, so the sound stops at once even while the player is being released.
  const stopCurrentPlayer = useCallback(() => {
    const player = musicRef.current;
    musicRef.current = null;
    loadedTrackRef.current = null;
    player?.pause();
    player?.remove();
  }, []);

  const applyMusicChoice = useCallback((next: MusicChoice) => {
    setTrackId(next.trackId);
    setMusicOn(next.enabled);
    if (!next.enabled) {
      stopCurrentPlayer();
      return;
    }
    if (musicRef.current && loadedTrackRef.current === next.trackId) return;
    // The previous track stops here, before the new one starts, so two tracks never play together.
    stopCurrentPlayer();
    const track = WORKOUT_TRACKS.find((item) => item.id === next.trackId) ?? WORKOUT_TRACKS[0];
    const player = createAudioPlayer({ uri: trackSource(track) });
    player.loop = true;
    player.volume = speakingRef.current ? MUSIC_DUCK_VOLUME : 1;
    musicRef.current = player;
    loadedTrackRef.current = next.trackId;
    setPlayerVersion((version) => version + 1);
  }, [stopCurrentPlayer]);

  // Removes the player when the screen goes away.
  useEffect(() => {
    return () => stopCurrentPlayer();
  }, [stopCurrentPlayer]);
  const step = steps[stepIndex] ?? null;
  // The workout can only finish when the day has exercises. Until they load, or when there are none, nothing runs.
  const hasSteps = exercises.length > 0 && sessionDone !== null;
  const finished = hasSteps && stepIndex >= steps.length;
  // The screen stays mounted between visits. When the day or the session changes, the workout starts again from its first step.
  const runKey = `${day ?? ''}|${session ?? ''}`;
  const [shownRunKey, setShownRunKey] = useState(runKey);
  if (runKey !== shownRunKey) {
    setShownRunKey(runKey);
    setStepIndex(0);
    setRemaining(READY_SECONDS);
    setRunning(true);
    setSessionDone(null);
  }
  // Android keeps audio running when the app goes to the background or the phone locks, unless the app pauses it. So the music
  // is held while the app is not in the foreground, and starts again when it returns, if the workout is still running.
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  // Music from this screen mixes with the sounds of the rest of the workout (the voice that reads exercise names) and ducks
  // other apps while it plays. It never plays in the background, and it plays even when the phone is on silent.
  useEffect(() => {
    if (!screenFocused) return;
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers', shouldPlayInBackground: false }).catch(() => undefined);
  }, [screenFocused]);

  // The music plays only while the workout runs, the music is on, the app is in the foreground and it has not been paused from the drawer.
  useEffect(() => {
    const player = musicRef.current;
    if (!player) return;
    if (screenFocused && appActive && musicOn && running && !finished && !musicPaused) player.play();
    else player.pause();
  }, [screenFocused, appActive, playerVersion, running, finished, musicPaused, musicOn, trackId]);
  // The workout screen stays mounted when the person leaves it. Leaving stops the music and removes its player; showing the
  // screen again reads the setting and starts a fresh player, so a change made in Fit me settings applies to this workout.
  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      let active = true;
      void loadMusicChoice().then((choice) => {
        if (active) applyMusicChoice(choice);
      });
      return () => {
        active = false;
        setScreenFocused(false);
        stopCurrentPlayer();
      };
    }, [applyMusicChoice, stopCurrentPlayer]),
  );

  // Pauses or resumes the music from the music drawer. Pausing stops the sound at once; resuming starts it again.
  // Nothing happens when music is off in the settings.
  function toggleMusic() {
    if (!musicOn) return;
    const nextPaused = !musicPaused;
    setMusicPaused(nextPaused);
    if (nextPaused) musicRef.current?.pause();
  }

  // Changes the track: the chosen one is saved, and a playing workout switches to it at once.
  function swapTrack(id: string) {
    void saveMusicChoice({ trackId: id });
    applyMusicChoice({ enabled: musicOn, trackId: id });
  }

  // Moves to the previous or next track in the list.
  function stepTrack(delta: number) {
    const index = WORKOUT_TRACKS.findIndex((track) => track.id === trackId);
    swapTrack(WORKOUT_TRACKS[(index + delta + WORKOUT_TRACKS.length) % WORKOUT_TRACKS.length].id);
  }

  // Turns the workout music on or off. Off stops it; on resumes it while the workout runs.
  function toggleMusicOn(enabled: boolean) {
    void saveMusicChoice({ enabled });
    applyMusicChoice({ enabled, trackId });
    setMusicPaused(!enabled);
  }

  const currentTrack = WORKOUT_TRACKS.find((track) => track.id === trackId) ?? WORKOUT_TRACKS[0];
  const shownExercise = step && step.kind === 'work' ? step.exercise : null;
  const detail = useExerciseDetail(shownExercise?.exercise_id ?? null);

  // When an exercise comes on screen (its first set), its name is read aloud. This runs only when the voice is already on the phone,
  // so the workout never starts a download by itself.
  const firstSetName = step?.kind === 'work' && step.setNo === 1 ? step.exercise.name : null;
  const firstSetKey = step?.kind === 'work' && step.setNo === 1 ? `${step.index}-${step.exercise.exercise_id}` : null;
  // While the name is spoken, the music is turned down, and turned back up when the speaking ends.
  useEffect(() => {
    if (!firstSetName || getVoiceState().status !== 'ready') return;
    const setMusicLevel = (ducked: boolean) => {
      speakingRef.current = ducked;
      if (musicRef.current) musicRef.current.volume = ducked ? MUSIC_DUCK_VOLUME : 1;
    };
    return readAloud([firstSetName], {
      onStep: () => setMusicLevel(true),
      onDone: () => setMusicLevel(false),
      onError: () => setMusicLevel(false),
    });
  }, [firstSetKey, firstSetName]);

  // Turns the music down while the voice speaks, and back up when it stops (the same as the exercise name).
  const duckMusic = (ducked: boolean) => {
    speakingRef.current = ducked;
    if (musicRef.current) musicRef.current.volume = ducked ? MUSIC_DUCK_VOLUME : 1;
  };

  function stopReading() {
    readCancelRef.current?.();
    readCancelRef.current = null;
    duckMusic(false);
    setReading(false);
  }

  // The mic in the info sheet: reads the exercise name and its instructions with the downloaded voice.
  function toggleReading() {
    if (reading) {
      stopReading();
      return;
    }
    if (!shownExercise) return;
    if (getVoiceState().status !== 'ready') {
      setReadMessage('Download the voice in Settings to read the exercise aloud.');
      return;
    }
    setReadMessage(null);
    setReading(true);
    readCancelRef.current = readAloud([shownExercise.name, ...(detail.data?.instructions ?? shownExercise.instructions ?? [])], {
      onStep: () => duckMusic(true),
      onDone: () => {
        readCancelRef.current = null;
        duckMusic(false);
        setReading(false);
      },
      onError: (message) => {
        readCancelRef.current = null;
        duckMusic(false);
        setReading(false);
        setReadMessage(message);
      },
    });
  }

  // Once the workout is complete, the count goes down and Finish is pressed by itself when it reaches zero.
  useEffect(() => {
    if (!finished) return;
    let left = AUTO_FINISH_SECONDS;
    const id = setInterval(() => {
      left -= 1;
      setAutoFinishIn(left);
      if (left <= 0) {
        clearInterval(id);
        finishWorkout();
      }
    }, 1000);
    return () => clearInterval(id);
    // finishWorkout reads the current day and progress only when the count ends, so the count is started once per completion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  // Moves to the next step, and starts its timer if it has one.
  function next() {
    const target = stepIndex + 1;
    const upcoming = steps[target];
    setRemaining(upcoming && 'seconds' in upcoming ? upcoming.seconds ?? 0 : 0);
    setStepIndex(target);
  }

  // Jumps to a step, and starts its timer if it has one.
  function jumpTo(target: number) {
    const s = steps[target];
    setStepIndex(target);
    setRemaining(s && 'seconds' in s ? s.seconds ?? 0 : 0);
  }

  // Goes back one step (a set or a rest) so it can be done again.
  function goBackStep() {
    if (stepIndex > 0) jumpTo(stepIndex - 1);
  }

  // Index of the first set of the next exercise, or the end of the workout when this is the last exercise.
  const currentExerciseIndex = step?.kind === 'work' ? step.index : -1;
  const nextExerciseStart = steps.findIndex((st, i) => i > stepIndex && st.kind === 'work' && st.setNo === 1 && st.index > currentExerciseIndex);
  const canSkipExercise = step?.kind === 'work';

  // The forward button: a set still pending for this exercise comes next (after its rest). When the last set is reached, the exercise
  // is marked completed on the phone and the next exercise starts (or the workout ends).
  function skipExercise() {
    if (step?.kind !== 'work') return;
    const nextSet = steps.findIndex((st, i) => i > stepIndex && st.kind === 'work' && st.index === currentExerciseIndex);
    if (nextSet !== -1) {
      const restBeforeSet = steps[nextSet - 1];
      jumpTo(restBeforeSet?.kind === 'rest' ? nextSet - 1 : nextSet);
      return;
    }
    completeExercise(step.exercise);
    if (nextExerciseStart === -1) {
      setStepIndex(steps.length);
      return;
    }
    // The rest step that comes before the next exercise is shown first, so the person has a rest before it starts.
    const restBefore = steps[nextExerciseStart - 1];
    jumpTo(restBefore?.kind === 'rest' ? nextExerciseStart - 1 : nextExerciseStart);
  }

  // Counts down the current timed step. When it ends, the next step starts.
  useEffect(() => {
    if (!running || !step || finished || !hasSteps) return;
    const timed = step.kind === 'ready' || step.kind === 'rest' || (step.kind === 'work' && step.seconds !== null);
    if (!timed) return;
    const timer = setInterval(() => {
      setRemaining((seconds) => {
        if (seconds > 1) return seconds - 1;
        setStepIndex((i) => {
          const upcoming = steps[i + 1];
          setRemaining(upcoming && 'seconds' in upcoming ? upcoming.seconds ?? 0 : 0);
          return i + 1;
        });
        return 0;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, step, finished, steps, hasSteps]);

  const back = () => goBackOr(router, '/(app)/fit-me/week' as Href);

  // When a session starts, the exercises already done are read fresh from the phone (the week screen may have changed them).
  const [loadedRunKey, setLoadedRunKey] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!day || loadedRunKey === runKey) return;
      let active = true;
      AsyncStorage.getItem(`fit-me.progress.${weekKey}`)
        .then((raw) => {
          if (!active) return;
          const parsed = raw ? (JSON.parse(raw) as { done?: string[] }) : {};
          setSessionDone(new Set(parsed.done ?? []));
          setLoadedRunKey(runKey);
        })
        .catch(() => {
          if (!active) return;
          setSessionDone(new Set());
          setLoadedRunKey(runKey);
        });
      return () => {
        active = false;
      };
    }, [day, runKey, weekKey, loadedRunKey]),
  );

  // When a set is finished and the workout moves on, its exercise is marked done on the phone, the same as the week screen tick.
  // A skipped exercise is not marked, and neither is the step that is only backed out of.
  const prevStepRef = useRef(stepIndex);
  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = stepIndex;
    const finishedStep = steps[prev];
    if (!day || stepIndex !== prev + 1 || stepIndex >= steps.length) return;
    if (!finishedStep || finishedStep.kind !== 'work' || finishedStep.setNo !== finishedStep.setsTotal) return;
    completeExercise(finishedStep.exercise);
    // Runs only when the step index changes, so the progress hook is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex]);

  // Finish marks every exercise of the day done on the phone, and sends the day's completion to the server.
  function finishWorkout() {
    if (day) {
      exercises.forEach((exercise) => {
        const key = `${day}|${exercise.name}`;
        if (!progress.done.includes(key)) progress.toggleDone(key);
      });
      progress.recordDayTotal(day, exercises.length);
      const ids = exercises.map((exercise) => exercise.exercise_id).filter((id): id is string => !!id);
      void saveCompletion(day, ids);
    }
    back();
  }

  // The first exercise still to do, shown on the get-ready step.
  const firstPending = sessionDone ? exercises.find((e) => !sessionDone.has(`${day}|${e.name}`) && !e.saved_to_cloud) ?? null : exercises.find((e) => !e.saved_to_cloud) ?? null;

  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2, '0');
  const clock = `${minutes}:${seconds}`;
  // The length of the timed step on screen, so the ring empties over it.
  const stepTotal = step && 'seconds' in step ? step.seconds ?? 0 : 0;

  return (
    <View style={[s.screen, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <View style={s.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={({ pressed }) => [s.round, pressed && s.pressed]}>
          <Ionicons name="chevron-back" size={20} color={t.ink} />
        </Pressable>
        <Text style={s.heading}>Workout</Text>
        <View style={s.headerRight}>
          <Pressable accessibilityRole="button" accessibilityLabel="Workout music" hitSlop={8} onPress={() => setMusicOpen(true)} style={({ pressed }) => [s.round, pressed && s.pressed]}>
            <Ionicons name="musical-notes-outline" size={20} color={t.ink} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        {finished ? (
          <View style={s.center}>
            <View style={s.doneMark}>
              <Ionicons name="checkmark" size={56} color={t.accent} />
            </View>
            <Text style={s.title}>Workout complete</Text>
            <Text style={s.caption}>Well done. Your progress is saved.</Text>
            <Text style={s.caption}>{`Finishing in ${autoFinishIn} s`}</Text>
          </View>
        ) : step?.kind === 'ready' && hasSteps ? (
          <ReadyPanel exercise={firstPending}seconds={remaining} total={READY_SECONDS} />
        ) : step?.kind === 'rest' ? (
          <View style={s.workBlock}>
            <Text style={s.exerciseLabel}>Rest</Text>
            <View style={s.center}>
              <Countdown label={clock} seconds={remaining} total={stepTotal} />
            </View>
            <View style={s.nextCard}>
              <Text style={s.statLabel}>Next up</Text>
              <Text style={s.nextName}>{step.next}</Text>
            </View>
          </View>
        ) : step?.kind === 'work' ? (
          <View style={s.workBlock}>
            <ExercisePreview exercise={shownExercise} style={s.workPicture} />
            <View style={s.nameRow}>
              <View style={s.nameBlock}>
                <Text style={s.exerciseLabel}>{`Exercise ${step.index + 1} of ${step.total}`}</Text>
                <Text style={s.exerciseName}>{step.exercise.name}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Exercise information" hitSlop={10} onPress={() => { setReadMessage(null); setInfoOpen(true); }} style={({ pressed }) => [s.infoIcon, pressed && s.pressed]}>
                <Ionicons name="information-circle-outline" size={22} color={t.ink} />
              </Pressable>
            </View>
            <View style={s.statRow}>
              <View style={s.stat}>
                <Text style={s.statLabel}>Set</Text>
                <Text style={s.statValue}>{`${step.setNo} of ${step.setsTotal}`}</Text>
              </View>
              <View style={s.stat}>
                <Text style={s.statLabel}>{step.seconds !== null ? 'Hold' : 'Reps'}</Text>
                <Text style={s.statValue}>{step.seconds !== null ? `${step.seconds} s` : step.exercise.reps ?? 'Do the reps'}</Text>
              </View>
            </View>
            {step.seconds !== null ? (
              <View style={s.center}>
                <Countdown label={clock} seconds={remaining} total={stepTotal} />
              </View>
            ) : null}
          </View>
        ) : null}

        {!dayDetail.isPending && exercises.length === 0 ? <Text style={s.caption}>No exercises for this day.</Text> : null}
      </ScrollView>

      {/* The action sits at the bottom of the screen, where the thumb reaches it. */}
      <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>
        {!finished && step && step.kind === 'work' ? (
          <View style={s.controlRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back to the previous step"
              disabled={stepIndex === 0}
              onPress={goBackStep}
              style={({ pressed }) => [s.sideBtn, stepIndex === 0 && s.off, pressed && s.pressed]}>
              <Ionicons name="play-skip-back" size={20} color={stepIndex === 0 ? t.inkMuted : t.ink} />
            </Pressable>
            {step.seconds === null ? (
              <Pressable accessibilityRole="button" onPress={next} style={({ pressed }) => [s.primary, s.grow, pressed && s.pressed]}>
                <Text style={s.primaryText}>Done</Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setRunning((r) => !r)} style={({ pressed }) => [s.primary, s.grow, pressed && s.pressed]}>
                <Text style={s.primaryText}>{running ? 'Pause' : 'Resume'}</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go to the next set, or the next exercise when this one is finished"
              disabled={!canSkipExercise}
              onPress={skipExercise}
              style={({ pressed }) => [s.sideBtn, !canSkipExercise && s.off, pressed && s.pressed]}>
              <Ionicons name="play-skip-forward" size={20} color={canSkipExercise ? t.ink : t.inkMuted} />
            </Pressable>
          </View>
        ) : null}

        {!finished && step && step.kind === 'rest' ? (
          <Pressable accessibilityRole="button" onPress={next} style={({ pressed }) => [s.primary, pressed && s.pressed]}>
            <Text style={s.primaryText}>Skip rest</Text>
          </Pressable>
        ) : null}

        {!finished && hasSteps && step && step.kind === 'ready' ? (
          <Pressable accessibilityRole="button" onPress={next} style={({ pressed }) => [s.secondary, pressed && s.pressed]}>
            <Text style={s.secondaryText}>Start now</Text>
          </Pressable>
        ) : null}

        {finished ? (
          <Pressable accessibilityRole="button" onPress={finishWorkout} style={({ pressed }) => [s.primary, pressed && s.pressed]}>
            <Text style={s.primaryText}>Finish</Text>
          </Pressable>
        ) : null}
      </View>

      {finished ? <Celebration burstId={1} withSound /> : null}

      <BottomSheet visible={infoOpen} onClose={() => { stopReading(); setInfoOpen(false); }}>
        {shownExercise ? (
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={s.info}>
            <View style={s.infoHead}>
              <Text style={[s.infoTitle, s.titleText]}>{shownExercise.name}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={reading ? 'Stop reading the exercise' : 'Read the exercise aloud'}
                hitSlop={10}
                onPress={toggleReading}
                style={({ pressed }) => [s.infoIcon, pressed && s.pressed]}>
                <Ionicons name={reading ? 'stop-circle-outline' : 'mic-outline'} size={22} color={reading ? t.accent : t.ink} />
              </Pressable>
            </View>
            {readMessage ? <Text style={s.infoBody}>{readMessage}</Text> : null}
            {detail.data?.description ? <Text style={s.infoBody}>{detail.data.description}</Text> : null}
            <Text style={s.infoLabel}>Instructions</Text>
            {(detail.data?.instructions ?? shownExercise.instructions ?? []).map((line, i) => (
              <Text key={i} style={s.infoBody}>{`${i + 1}. ${line}`}</Text>
            ))}
            {detail.data?.primary_muscles?.length ? <Text style={s.infoLabel}>Primary muscles</Text> : null}
            {detail.data?.primary_muscles?.length ? <Text style={s.infoBody}>{detail.data.primary_muscles.join(', ')}</Text> : null}
            {detail.data?.secondary_muscles?.length ? <Text style={s.infoLabel}>Secondary muscles</Text> : null}
            {detail.data?.secondary_muscles?.length ? <Text style={s.infoBody}>{detail.data.secondary_muscles.join(', ')}</Text> : null}
            {detail.data?.equipment ? <Text style={s.infoLabel}>Equipment</Text> : null}
            {detail.data?.equipment ? <Text style={s.infoBody}>{detail.data.equipment}</Text> : null}
          </ScrollView>
        ) : null}
      </BottomSheet>

      <BottomSheet visible={musicOpen} onClose={() => setMusicOpen(false)}>
        <View style={s.musicSheet}>
          <View style={s.musicHeader}>
            <Text style={s.musicTitle}>Music</Text>
            <PinkSwitch accessibilityLabel="Play music during a workout" value={musicOn} onValueChange={toggleMusicOn} />
          </View>

          <View style={s.nowRow}>
            <View style={s.art}>
              <Ionicons name="musical-notes" size={22} color={t.onAccent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.nowTitle} numberOfLines={1}>{currentTrack.title}</Text>
              <Text style={s.nowSub} numberOfLines={1}>{currentTrack.by}</Text>
            </View>
          </View>

          <View style={s.controls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous track"
              disabled={!musicOn}
              onPress={() => stepTrack(-1)}
              style={({ pressed }) => [s.ctrl, !musicOn && s.off, pressed && s.pressed]}>
              <Ionicons name="play-back" size={22} color={t.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={musicPaused ? 'Play music' : 'Stop music'}
              disabled={!musicOn}
              onPress={toggleMusic}
              style={({ pressed }) => [s.playBig, !musicOn && s.off, pressed && s.pressed]}>
              <Ionicons name={musicPaused ? 'play' : 'pause'} size={28} color={t.onAccent} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next track"
              disabled={!musicOn}
              onPress={() => stepTrack(1)}
              style={({ pressed }) => [s.ctrl, !musicOn && s.off, pressed && s.pressed]}>
              <Ionicons name="play-forward" size={22} color={t.ink} />
            </Pressable>
          </View>

          <Text style={s.musicCaption}>Streaming from the internet</Text>

          <Pressable accessibilityRole="button" onPress={() => setMusicOpen(false)} style={({ pressed }) => [s.primary, pressed && s.pressed]}>
            <Text style={s.primaryText}>Done</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}

// The picture of an exercise. Shown over a placeholder, so a missing or unloaded picture never leaves an empty box.
// The pictures of the exercise are shown one after another in a loop, every PICTURE_LOOP_MS.
const PICTURE_LOOP_MS = 1500;

function ExercisePreview({ exercise, style }: { exercise: TimetableExercise | null; style: ViewStyle }) {
  const { t } = useWorkoutTheme();
  const slots = useMemo(() => {
    if (!exercise) return [];
    if (exercise.image_slots && exercise.image_slots.length > 0) return exercise.image_slots;
    return exercise.image_slot ? [exercise.image_slot] : [];
  }, [exercise]);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (slots.length < 2) return;
    const timer = setInterval(() => setFrame((i) => (i + 1) % slots.length), PICTURE_LOOP_MS);
    return () => clearInterval(timer);
  }, [slots]);
  const slot = slots.length > 0 ? slots[frame % slots.length] : null;
  return (
    <View style={[{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      <Ionicons name="body-outline" size={56} color={t.inkMuted} />
      {exercise && exercise.exercise_id && slot ? (
        <>
          {/* The same picture, blurred and filling the card, so the edges are never bare. */}
          <ExercisePicture exerciseId={exercise.exercise_id} slot={slot} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={24} />
          <ExercisePicture exerciseId={exercise.exercise_id} slot={slot} style={StyleSheet.absoluteFill} contentFit="contain" />
        </>
      ) : null}
    </View>
  );
}

// A countdown ring: the pink arc empties over the step, the time sits in the middle.
function Countdown({ label, seconds, total }: { label: string; seconds: number; total: number }) {
  const { t, s } = useWorkoutTheme();
  const size = 124;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = total > 0 ? Math.max(0, Math.min(1, seconds / total)) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', marginVertical: 8 }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={t.surfaceCount} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={t.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - progress)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={s.countNum}>{label}</Text>
    </View>
  );
}

// The "get ready" step: the first exercise shown, its name, and a countdown ring that empties over the ready seconds.
function ReadyPanel({ exercise, seconds, total }: { exercise: TimetableExercise | null; seconds: number; total: number }) {
  const { s } = useWorkoutTheme();
  return (
    <View style={s.center}>
      <Text style={s.kicker}>Get ready</Text>
      <ExercisePreview exercise={exercise} style={s.pictureWrap} />
      <Text style={s.title}>{exercise?.name ?? 'Your workout'}</Text>
      <Countdown label={`${seconds}`} seconds={seconds} total={total} />
      <Text style={s.caption}>It starts on its own, or tap Start now.</Text>
    </View>
  );
}

function makeStyles(t: FitMeTokens) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.canvasMid },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: FIT_ME_SPACE.lg, paddingBottom: FIT_ME_SPACE.sm },
    headerRight: { flexDirection: 'row', gap: FIT_ME_SPACE.xs },
    round: {
      width: 40,
      height: 40,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    heading: { fontFamily: Font.semibold, fontSize: 18, lineHeight: 24, color: t.ink },
    body: { paddingHorizontal: FIT_ME_SPACE.lg, paddingTop: FIT_ME_SPACE.xs, gap: FIT_ME_SPACE.sm },
    center: { width: '100%', alignItems: 'center', gap: FIT_ME_SPACE.sm },
    kicker: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    footer: { paddingHorizontal: FIT_ME_SPACE.lg, paddingTop: FIT_ME_SPACE.xs, gap: FIT_ME_SPACE.xs },
    pictureWrap: {
      width: '100%',
      aspectRatio: 1.7,
      borderRadius: FIT_ME_RADIUS.card,
      borderWidth: 1,
      borderColor: t.borderSoft,
      backgroundColor: t.surfaceCard,
    },
    title: { fontFamily: Font.bold, fontSize: 22, lineHeight: 28, color: t.ink, textAlign: 'center' },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
    titleText: { flexShrink: 1 },
    infoHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    infoIcon: { padding: 2 },
    big: { fontFamily: Font.bold, fontSize: 48, lineHeight: 54, color: t.ink, marginVertical: 24 },
    countNum: { position: 'absolute', fontFamily: Font.bold, fontSize: 36, lineHeight: 42, color: t.ink },
    caption: { fontFamily: Font.regular, fontSize: 14, lineHeight: 20, color: t.inkMuted, textAlign: 'center' },
    workBlock: { width: '100%', gap: FIT_ME_SPACE.md },
    workPicture: { width: '100%', height: 200, borderRadius: FIT_ME_RADIUS.card, borderWidth: 1, borderColor: t.borderSoft, backgroundColor: t.surfaceCard },
    exerciseLabel: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    exerciseName: { fontFamily: Font.bold, fontSize: 26, lineHeight: 32, color: t.ink },
    nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    nameBlock: { flex: 1, gap: 4 },
    statRow: { flexDirection: 'row', gap: 12 },
    stat: { flex: 1, gap: 4, padding: 14, borderRadius: FIT_ME_RADIUS.card, borderWidth: 1, borderColor: t.borderSoft, backgroundColor: t.surfaceCard },
    statLabel: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18, color: t.inkMuted },
    statValue: { fontFamily: Font.bold, fontSize: 22, lineHeight: 28, color: t.ink },
    nextCard: { width: '100%', gap: 4, padding: 14, borderRadius: FIT_ME_RADIUS.card, borderWidth: 1, borderColor: t.borderSoft, backgroundColor: t.surfaceCard },
    nextName: { fontFamily: Font.semibold, fontSize: 17, lineHeight: 22, color: t.ink },
    setLine: { fontFamily: Font.bold, fontSize: 22, lineHeight: 28, color: t.ink, textAlign: 'center', marginTop: 8 },
    doneMark: {
      width: 120,
      height: 120,
      borderRadius: FIT_ME_RADIUS.card,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 24,
      backgroundColor: t.surfaceCard,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    // The one action on each step: the same pink pill as Start exercise on the week screen.
    primary: { width: '100%', height: 60, borderRadius: FIT_ME_RADIUS.pill, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: Font.bold, fontSize: 18, color: t.onAccent },
    secondary: {
      width: '100%',
      height: 52,
      borderRadius: FIT_ME_RADIUS.pill,
      borderWidth: 1,
      borderColor: t.borderSoft,
      backgroundColor: t.surfaceButton,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryText: { fontFamily: Font.semibold, fontSize: 15, color: t.ink },
    pressed: { opacity: 0.85 },
    off: { opacity: 0.5 },
    controlRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.xs },
    grow: { flex: 1, width: 'auto' },
    sideBtn: {
      width: 56,
      height: 60,
      borderRadius: FIT_ME_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceButton,
      borderWidth: 1,
      borderColor: t.borderSoft,
    },
    musicSheet: { padding: FIT_ME_SPACE.lg, gap: FIT_ME_SPACE.md },
    musicHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    musicTitle: { fontFamily: Font.bold, fontSize: 20, color: t.ink },
    nowRow: { flexDirection: 'row', alignItems: 'center', gap: FIT_ME_SPACE.sm },
    art: { width: 56, height: 56, borderRadius: FIT_ME_RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent },
    nowTitle: { fontFamily: Font.semibold, fontSize: 16, color: t.ink },
    nowSub: { fontFamily: Font.regular, fontSize: 13, color: t.inkMuted },
    controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: FIT_ME_SPACE.sm },
    ctrl: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
    playBig: { width: 68, height: 68, borderRadius: FIT_ME_RADIUS.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent },
    musicCaption: { fontFamily: Font.regular, fontSize: 13, color: t.inkMuted, textAlign: 'center' },
    info: { padding: FIT_ME_SPACE.lg, gap: FIT_ME_SPACE.xs },
    infoTitle: { fontFamily: Font.bold, fontSize: 20, color: t.ink },
    infoLabel: { fontFamily: Font.semibold, fontSize: 14, color: t.ink, marginTop: FIT_ME_SPACE.xs },
    infoBody: { fontFamily: Font.regular, fontSize: 14, lineHeight: 20, color: t.inkMuted },
  });
}
