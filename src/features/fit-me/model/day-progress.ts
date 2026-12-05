import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

// The exercises the person added to a day, and the ones they completed. Saved on the phone only (never sent to the server), one
// record per week. Each exercise is keyed by its day and name, for example "Monday|Heel Flicks".
export interface WeekProgress {
  added: string[];
  done: string[];
}

const EMPTY: WeekProgress = { added: [], done: [] };

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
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
            setState({ added: parsed.added ?? [], done: parsed.done ?? [] });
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

  return { added: state.added, done: state.done, toggleAdded, toggleDone };
}
