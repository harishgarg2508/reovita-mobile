import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';

import { useDietaryChart } from '@entities/dietary-chart';
import { useWaterHistory } from '@entities/water-intake';
import { tapSelection } from '@shared/lib';
import { goBackOr, ScreenHeader } from '@shared/ui';
import { Font, usePalette } from '@shared/ui/theme';

import { useWaterIntake } from '../model/use-water-intake';
import { weekKeysOf } from '../model/week-days';
import { WaterWeekStrip } from './water-week-strip';
import {
  WATER_CHUNKS,
  WATER_REMINDER_HOURS,
  chunkSizes,
  hourLabel,
  loadRemindersOn,
  loadWaterEvents,
  logWaterEvent,
  setWaterReminders,
  type WaterEvent,
  waterGoalMl,
} from '../model/water-intake';

// Today's date in India, as YYYY-MM-DD, the same day a chart is kept under.
function todayKey(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

// Water for today, split into chunks. The person marks each chunk when drunk. A reminder comes at each chunk's time.
// The goal is the chart's lower water figure: a general guide, not a medical target, and it needs clinical sign-off.
export function WaterIntakeScreen({ showHeader = true }: { showHeader?: boolean } = {}) {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const today = todayKey();
  const [selectedDay, setSelectedDay] = useState(today);
  const day = selectedDay;
  const isToday = selectedDay === today;
  const history = useWaterHistory(14);
  const counts = new Map((history.data ?? []).map((item) => [item.day, item]));
  const week = weekKeysOf(today).map((key) => ({ key, count: counts.get(key)?.taken_count ?? 0, total: WATER_CHUNKS }));
  const chart = useDietaryChart();
  const litresMin = chart.data?.chart.targets?.water_litres_min;

  const goal = litresMin != null ? waterGoalMl(litresMin) : 0;
  const sizes = chunkSizes(goal, WATER_CHUNKS);
  const { taken, ready, toggle } = useWaterIntake(day, WATER_CHUNKS);
  const [reminders, setReminders] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [events, setEvents] = useState<WaterEvent[]>([]);

  useEffect(() => {
    let alive = true;
    void loadRemindersOn().then((on) => {
      if (alive) setReminders(on);
    });
    void loadWaterEvents().then((list) => {
      if (alive) setEvents(list);
    });
    // Each reminder that is shown while the app is open is logged.
    const sub = Notifications.addNotificationReceivedListener((received) => {
      const title = received.request.content.title;
      if (title === 'Water') {
        void logWaterEvent('Reminder shown: time for your next glass').then(() => loadWaterEvents().then((list) => alive && setEvents(list)));
      }
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const recordEvent = (text: string) => {
    void logWaterEvent(text).then(() => loadWaterEvents().then(setEvents));
  };

  const drunkMl = sizes.reduce((sum, size, index) => sum + (taken[index] ? size : 0), 0);
  const doneCount = taken.filter(Boolean).length;

  const onRemindersChange = async (on: boolean) => {
    tapSelection();
    const ok = await setWaterReminders(on);
    if (!ok) {
      setNote('Allow notifications for VITA in your phone settings to get water reminders.');
      return;
    }
    setNote(null);
    setReminders(on);
    recordEvent(on ? 'Reminders switched on' : 'Reminders switched off');
    if (on) {
      const list = await loadWaterEvents();
      setEvents(list);
    }
  };

  return (
    <View style={[styles.page, { backgroundColor: p.bg, paddingTop: showHeader ? Math.max(insets.top, 12) : 0 }]}>
      {showHeader ? (
      <ScreenHeader
        onBack={() => {
          tapSelection();
          goBackOr(router, '/(app)/dietary-chart' as Href);
        }}
        title="Water today"
      />
      ) : null}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}>
        {chart.isPending ? (
          <ActivityIndicator color={p.accent} />
        ) : goal === 0 ? (
          <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[styles.title, { color: p.text }]}>No water goal yet</Text>
            <Text style={[styles.body, { color: p.muted }]}>Make today&apos;s diet chart first. The water goal comes from it.</Text>
          </View>
        ) : (
          <>
            <WaterWeekStrip days={week} today={today} selected={selectedDay} onSelect={setSelectedDay} />
            <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
              <Text style={[styles.goal, { color: p.text }]}>{(goal / 1000).toFixed(1)} L goal</Text>
              <Text style={[styles.body, { color: p.muted }]}>
                {drunkMl} ml marked so far. {doneCount} of {WATER_CHUNKS} taken.
              </Text>
            </View>

            <View style={styles.chunks}>
              {WATER_REMINDER_HOURS.map((hour, index) => {
                const done = ready && taken[index];
                return (
                  <Pressable
                    key={hour}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done, disabled: !isToday }}
                    disabled={!isToday}
                    accessibilityLabel={`${sizes[index]} ml at ${hourLabel(hour)}, ${done ? 'taken' : 'not taken yet'}`}
                    onPress={() => {
                      if (!isToday) return;
                      tapSelection();
                      recordEvent(`${sizes[index]} ml at ${hourLabel(hour)} ${taken[index] ? 'unmarked' : 'marked as taken'}`);
                      toggle(index);
                    }}
                    style={({ pressed }) => [
                      styles.chunk,
                      { borderColor: done ? p.accent : p.border, backgroundColor: done ? p.accentSoft : p.card, opacity: !isToday ? 0.5 : pressed ? 0.85 : 1 },
                    ]}>
                    <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={done ? p.accent : p.muted} />
                    <View style={styles.chunkText}>
                      <Text style={[styles.chunkMl, { color: p.text }]} numberOfLines={1}>{sizes[index]} ml</Text>
                      <Text style={[styles.chunkTime, { color: p.muted }]} numberOfLines={1}>{hourLabel(hour)}</Text>
                    </View>
                    <Text style={[styles.chunkState, { color: done ? p.text : p.muted }]} numberOfLines={1}>{done ? 'Taken' : 'Not yet'}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
              <View style={styles.reminderRow}>
                <Text style={[styles.reminderText, { color: p.text }]}>Remind me at each time</Text>
                <Switch value={reminders} onValueChange={onRemindersChange} accessibilityLabel="Remind me to drink water" />
              </View>
              {note ? <Text style={[styles.body, { color: p.muted }]}>{note}</Text> : null}
            </View>
          </>
        )}

        {events.length > 0 ? (
          <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[styles.title, { color: p.text }]}>Water log</Text>
            {events.slice(0, 8).map((event, index) => (
              <Text key={`${event.at}-${index}`} style={[styles.body, { color: p.muted }]}>
                {new Date(event.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · {event.text}
              </Text>
            ))}
          </View>
        ) : null}

        <Text style={[styles.body, { color: p.muted }]}>
          This is a general guide. If you have a kidney or heart condition, check your water goal with your doctor first.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 22, paddingTop: 8, gap: 14 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 8 },
  title: { fontFamily: Font.bold, fontSize: 17 },
  goal: { fontFamily: Font.bold, fontSize: 24 },
  body: { fontFamily: Font.regular, fontSize: 13, lineHeight: 19 },
  chunks: { gap: 8 },
  chunk: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  chunkText: { flex: 1, gap: 2 },
  chunkMl: { fontFamily: Font.semibold, fontSize: 16 },
  chunkTime: { fontFamily: Font.regular, fontSize: 12 },
  chunkState: { fontFamily: Font.semibold, fontSize: 13 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  reminderText: { fontFamily: Font.semibold, fontSize: 14 },
});
