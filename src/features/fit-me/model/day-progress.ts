import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

// The exercises the person added to a day, and the ones they completed. Saved on the phone only (never sent to the server), one
// record per week. Each exercise is keyed by its day and name, for example "Monday|Heel Flicks".
export interface WeekProgress {
  added: string[];
  done: string[];
  // How many exercises each day has, remembered the first time the day is opened (so the day strip can show a tick without loading every day).
  totals?: Record<string, number>;
  // The sets and reps the person entered for each done exercise, by the same key. Sent to the server with the done list.
  logs?: Record<string, { sets_done: number | null; reps_done: number | null }>;
}

const EMPTY: WeekProgress = { added: [], done: [], totals: {}, logs: {} };

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

// Removes the saved progress of every week. Called when a new timetable is created, because the old ticks belong to the old plan.
export async function clearAllWeekProgress(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const stale = keys.filter((key) => key.startsWith('fit-me.progress.'));
  if (stale.length > 0) await AsyncStorage.multiRemove(stale);
}

export function useWeekProgress(weekKey: string) {
  const storageKey = `fit-me.progress.${weekKey}`;
  const [state, setState] = useState<WeekProgress>(EMPTY);
  // The week whose saved record has been read. Until it matches, nothing is written, so a load never overwrites a saved week.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loaded = loadedKey === storageKey;

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!active) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as Partial<WeekProgress>;
            setState({ added: parsed.added ?? [], done: parsed.done ?? [], totals: parsed.totals ?? {}, logs: parsed.logs ?? {} });
          } catch {
            setState(EMPTY);
          }
        } else {
          setState(EMPTY);
        }
        setLoadedKey(storageKey);
      })
      .catch(() => {
        if (active) setLoadedKey(storageKey);
      });
    return () => {
      active = false;
    };
  }, [storageKey]);

  // Saved after every change, once the saved record has been read (so a load never overwrites it).
  useEffect(() => {
    if (!loaded) return;
    void AsyncStorage.setItem(storageKey, JSON.stringify(state)).catch(() => undefined);
  }, [state, loaded, storageKey]);

  // Read again each time the screen is shown, so a change made on another screen (the workout) is seen here.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      AsyncStorage.getItem(storageKey)
        .then((raw) => {
          if (!active || !raw) return;
          const parsed = JSON.parse(raw) as Partial<WeekProgress>;
          setState({ added: parsed.added ?? [], done: parsed.done ?? [], totals: parsed.totals ?? {}, logs: parsed.logs ?? {} });
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [storageKey]),
  );

  // Adds or removes an exercise from the day. Removing it also clears its completion.
  const toggleAdded = useCallback((id: string) => {
    setState((current) => {
      if (current.added.includes(id)) {
        return { added: current.added.filter((item) => item !== id), done: current.done.filter((item) => item !== id) };
      }
      return { ...current, added: [...current.added, id] };
    });
  }, []);

  // Marks an added exercise as done, or takes the mark back.
  const toggleDone = useCallback((id: string) => {
    setState((current) => ({ ...current, done: toggle(current.done, id) }));
  }, []);

  // Remembers the sets and reps entered for an exercise.
  const setLog = useCallback((key: string, values: { sets_done: number | null; reps_done: number | null }) => {
    setState((current) => ({ ...current, logs: { ...(current.logs ?? {}), [key]: values } }));
  }, []);

  // Remembers how many exercises a day has. Only changes when the number is different.
  const recordDayTotal = useCallback((dayName: string, total: number) => {
    setState((current) => {
      if ((current.totals ?? {})[dayName] === total) return current;
      return { ...current, totals: { ...(current.totals ?? {}), [dayName]: total } };
    });
  }, []);

  return { added: state.added, done: state.done, totals: state.totals ?? {}, logs: state.logs ?? {}, toggleAdded, toggleDone, setLog, recordDayTotal };
}
