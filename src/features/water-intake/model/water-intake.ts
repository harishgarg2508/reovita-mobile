import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Water is drunk in chunks, one for each reminder. Reminder hours are local time.
export const WATER_REMINDER_HOURS = [9, 11, 13, 15, 17, 19] as const;
export const WATER_CHUNKS = WATER_REMINDER_HOURS.length;

const REMINDERS_KEY = 'water-reminders-on';
const REMINDER_PREFIX = 'water-chunk-';

// The goal in ml, from the chart's lower water figure in litres, rounded to 50 ml.
export function waterGoalMl(litresMin: number): number {
  return Math.round((litresMin * 1000) / 50) * 50;
}

// Splits the goal into chunks of 50 ml steps. The last chunk takes whatever is left, so the chunks add up to the goal.
export function chunkSizes(goalMl: number, count: number): number[] {
  const base = Math.floor(goalMl / count / 50) * 50;
  const sizes = Array.from({ length: count }, () => base);
  sizes[count - 1] += goalMl - base * count;
  return sizes;
}

export function hourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'pm' : 'am';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}



export async function loadRemindersOn(): Promise<boolean> {
  return (await AsyncStorage.getItem(REMINDERS_KEY)) === 'true';
}

// Turns the reminders on or off. Returns false when the person has not allowed notifications.
// The notification text has no health figures: it only says it is time for water.
export async function setWaterReminders(on: boolean): Promise<boolean> {
  // Scheduled notifications exist only on the phone; on web the reminders cannot be set.
  if (Platform.OS === 'web') return false;
  if (!on) {
    await Promise.all(
      WATER_REMINDER_HOURS.map((_, index) => Notifications.cancelScheduledNotificationAsync(`${REMINDER_PREFIX}${index}`)),
    );
    await AsyncStorage.setItem(REMINDERS_KEY, 'false');
    await logWaterEvent('Reminders off');
    return true;
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;
  // A confirmation notification right away, so the person knows the reminders are on.
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Water reminders are on', body: 'We will remind you at each chunk time.' },
    trigger: null,
  });
  await Promise.all(
    WATER_REMINDER_HOURS.map((hour, index) =>
      Notifications.scheduleNotificationAsync({
        identifier: `${REMINDER_PREFIX}${index}`,
        content: { title: 'Water', body: 'Time for your next glass of water.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0 },
      }),
    ),
  );
  await AsyncStorage.setItem(REMINDERS_KEY, 'true');
  await logWaterEvent(`Reminders on: ${WATER_REMINDER_HOURS.map(hourLabel).join(', ')}`);
  return true;
}

// A short log of water events on this device: reminders turned on or off, a chunk marked or unmarked, a reminder shown.
const EVENTS_KEY = 'water-events';
const EVENTS_LIMIT = 100;

export type WaterEvent = { at: string; text: string };

export async function loadWaterEvents(): Promise<WaterEvent[]> {
  const raw = await AsyncStorage.getItem(EVENTS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WaterEvent[]) : [];
  } catch {
    return [];
  }
}

export async function logWaterEvent(text: string): Promise<void> {
  const events = await loadWaterEvents();
  const next = [{ at: new Date().toISOString(), text }, ...events].slice(0, EVENTS_LIMIT);
  await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(next));
}
