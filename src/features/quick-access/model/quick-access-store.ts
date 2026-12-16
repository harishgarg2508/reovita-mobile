import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { DEFAULT_QUICK_ACCESS, QUICK_ACCESS_LIMIT, isQuickAccessId, type QuickAccessId } from './quick-access-items';

// The tiles the person chose for the dashboard, kept on this phone only.
const STORAGE_KEY = 'dashboard.quickAccess.v1';

let current: QuickAccessId[] = DEFAULT_QUICK_ACCESS;
let loadStarted = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function loadSaved() {
  if (loadStarted) return;
  loadStarted = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    // A saved choice must have exactly QUICK_ACCESS_LIMIT tiles; anything else falls back to the defaults.
    const next = parsed.filter(isQuickAccessId).slice(0, QUICK_ACCESS_LIMIT);
    if (next.length !== QUICK_ACCESS_LIMIT) return;
    current = next;
    emit();
  } catch {
    // A damaged or unreadable save keeps the defaults.
  }
}

function save(next: QuickAccessId[]) {
  current = next.slice(0, QUICK_ACCESS_LIMIT);
  emit();
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
}

// Adds a tile if there is room. Returns false when the dashboard is already full.
export function addQuickAccess(id: QuickAccessId): boolean {
  if (current.includes(id)) return true;
  if (current.length >= QUICK_ACCESS_LIMIT) return false;
  save([...current, id]);
  return true;
}

// Moves a showing tile from one slot to another. Used by the drag-to-reorder list.
export function moveQuickAccess(from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= current.length || to >= current.length) return;
  const next = [...current];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  save(next);
}

// Saves a new order for the showing tiles. Used by the drag-and-drop list.
export function setQuickAccessOrder(ids: QuickAccessId[]) {
  if (ids.length !== current.length) return;
  save(ids);
}

export function removeQuickAccess(id: QuickAccessId) {
  save(current.filter((item) => item !== id));
}

export function resetQuickAccess() {
  save(DEFAULT_QUICK_ACCESS);
}

export function useQuickAccess(): QuickAccessId[] {
  useEffect(() => {
    void loadSaved();
  }, []);
  return useSyncExternalStore(subscribe, () => current, () => current);
}
