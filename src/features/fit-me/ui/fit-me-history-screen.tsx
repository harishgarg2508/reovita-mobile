import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { useTimetableHistory } from '../model/timetable-api';
import { FIT_ME_SPACE, FIT_ME_TOKENS } from './fit-me.tokens';

// The exercise logs the server holds, by day, newest first. Shown read-only.
export function FitMeHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  const history = useTimetableHistory();
  const back = () => goBackOr(router, '/(app)/fit-me' as Href);

  return (
    <View style={[styles.root, { backgroundColor: t.canvasMid, paddingTop: insets.top + FIT_ME_SPACE.sm }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={styles.roundBtn}>
          <Ionicons name="chevron-back" size={20} color={t.ink} />
        </Pressable>
        <Text style={[styles.title, { color: t.ink }]}>History</Text>
        <View style={styles.roundBtn} />
      </View>

      {history.isPending ? (
        <ActivityIndicator style={styles.loader} color={t.accent} />
      ) : history.isError ? (
        <Text style={[styles.note, { color: t.inkMuted }]}>Your history could not be loaded. Check your connection and try again.</Text>
      ) : (history.data?.days.length ?? 0) === 0 ? (
        <Text style={[styles.note, { color: t.inkMuted }]}>No exercise logs saved to the cloud yet.</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {history.data?.days.map((day) => (
            <View key={day.date} style={[styles.card, { backgroundColor: t.surfaceCard, borderColor: t.borderSoft }]}>
              <Text style={[styles.date, { color: t.ink }]}>{formatDate(day.date)}</Text>
              {day.exercises.map((exercise, index) => (
                <View key={`${day.date}-${exercise.name}-${index}`} style={[styles.row, { borderTopColor: t.borderSoft }]}>
                  <Text style={[styles.name, { color: t.ink }]}>{exercise.name}</Text>
                  <Text style={[styles.values, { color: t.inkMuted }]}>
                    {exercise.sets_done ?? '–'} sets · {exercise.reps_done ?? '–'} reps
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function formatDate(iso: string): string {
  const [year, month, dayOfMonth] = iso.split('-').map(Number);
  return new Date(year, month - 1, dayOfMonth).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: FIT_ME_SPACE.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: FIT_ME_SPACE.md },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  loader: { marginTop: 40 },
  note: { fontSize: 14, marginTop: 24, textAlign: 'center' },
  list: { gap: 12, paddingBottom: 40 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  date: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 15, flex: 1, marginRight: 8 },
  values: { fontSize: 13 },
});
