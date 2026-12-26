import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { useTimetablePlan } from '../model/timetable-api';
import { FIT_ME_SPACE, FIT_ME_TOKENS } from './fit-me.tokens';
import { formatDate, goalLabel } from './fit-me-plans-screen';

// One timetable as a timeline: each day in order, its exercises, and what was logged on that day.
export function FitMePlanDetailScreen({ id }: { id: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  const plan = useTimetablePlan(id);
  const back = () => goBackOr(router, '/(app)/fit-me/plans' as Href);

  return (
    <View style={[styles.root, { backgroundColor: t.canvasMid, paddingTop: insets.top + FIT_ME_SPACE.sm }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={styles.roundBtn}>
          <Ionicons name="chevron-back" size={20} color={t.ink} />
        </Pressable>
        <Text style={[styles.title, { color: t.ink }]} numberOfLines={1}>
          {plan.data ? goalLabel(plan.data.goal) : 'Timetable'}
        </Text>
        <View style={styles.roundBtn} />
      </View>

      {plan.isPending ? (
        <ActivityIndicator style={styles.loader} color={t.accent} />
      ) : plan.isError || !plan.data ? (
        <Text style={[styles.note, { color: t.inkMuted }]}>This timetable could not be loaded.</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.timeline}>
          <Text style={[styles.meta, { color: t.inkMuted }]}>
            Made {formatDate(plan.data.created_at)}
            {plan.data.ended_at ? `, ended ${formatDate(plan.data.ended_at)}` : ', current'}
          </Text>
          {plan.data.report_advice ? (
            <View style={[styles.advice, { borderColor: t.borderSoft, backgroundColor: t.surfaceCard }]}>
              <Text style={[styles.adviceTitle, { color: t.ink }]}>Built from your report</Text>
              <Text style={[styles.meta, { color: t.inkMuted }]}>Report updated {formatDate(plan.data.report_advice.updated_at)}</Text>
              {plan.data.report_advice.focus ? <Text style={[styles.adviceText, { color: t.ink }]}>{plan.data.report_advice.focus}</Text> : null}
              {plan.data.report_advice.notes.map((note) => (
                <Text key={note} style={[styles.adviceText, { color: t.inkMuted }]}>
                  {note}
                </Text>
              ))}
            </View>
          ) : null}
          {plan.data.days.map((day) => (
            <View key={day.day} style={styles.dayRow}>
              <View style={styles.rail}>
                <View style={[styles.dot, { backgroundColor: t.accent }]} />
                <View style={[styles.line, { backgroundColor: t.borderSoft }]} />
              </View>
              <View style={[styles.dayCard, { backgroundColor: t.surfaceCard, borderColor: t.borderSoft }]}>
                <Text style={[styles.dayName, { color: t.ink }]}>
                  {day.day}
                  {day.date ? ` · ${formatDate(day.date)}` : ''}
                </Text>
                {day.title ? <Text style={[styles.meta, { color: t.inkMuted }]}>{day.title}</Text> : null}
                {day.exercises.map((exercise, index) => (
                  <View key={`${day.day}-${index}`} style={[styles.exercise, { borderTopColor: t.borderSoft }]}>
                    <Text style={[styles.name, { color: t.ink }]}>{exercise.name || 'Exercise'}</Text>
                    <Text style={[styles.values, { color: t.inkMuted }]}>
                      Plan {exercise.sets ?? '–'} sets{exercise.reps ? ` · ${exercise.reps} reps` : ''}
                    </Text>
                    <Text style={[styles.values, { color: exercise.logged ? t.accent : t.inkMuted }]}>
                      {exercise.logged ? `Done ${exercise.sets_done ?? '–'} sets · ${exercise.reps_done ?? '–'} reps` : 'Not logged'}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: FIT_ME_SPACE.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: FIT_ME_SPACE.md },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', flex: 1, textAlign: 'center' },
  loader: { marginTop: 40 },
  note: { fontSize: 14, marginTop: 24, textAlign: 'center' },
  timeline: { gap: 4, paddingBottom: 40 },
  advice: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14, gap: 6, marginBottom: 10 },
  adviceTitle: { fontSize: 15, fontWeight: '700' },
  adviceText: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 13, marginBottom: 8 },
  dayRow: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 18 },
  line: { flex: 1, width: 2, marginTop: 4 },
  dayCard: { flex: 1, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 12 },
  dayName: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  exercise: { paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, gap: 2 },
  name: { fontSize: 15, fontWeight: '600' },
  values: { fontSize: 13 },
});
