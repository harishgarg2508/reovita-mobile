import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Type, usePalette } from '@shared/ui/theme';

import { useClearTimetable, useFitnessCategories, useGenerateTimetable, type FitnessGoal } from '../model/timetable-api';

// The sheet that opens from a goal. The person sets the days a week and the minutes per session with a dialer. Create starts the build and
// closes the sheet at once; the Fit me screen then follows the build and says when it is ready.
export function PlanSheet({ goal, onStarted, busy = false }: { goal: FitnessGoal; onStarted: (jobId: string) => void; busy?: boolean }) {
  const p = usePalette();
  const categories = useFitnessCategories(true);
  const build = useGenerateTimetable();
  const clear = useClearTimetable();
  const [trainingDays, setTrainingDays] = useState(3);
  const [sessionMinutes, setSessionMinutes] = useState(30);
  const label = categories.data?.categories.find((c) => c.key === goal)?.label ?? '';
  const working = build.isPending || clear.isPending;

  // The current timetable is removed first, then the new one is made. If the removal fails, nothing new is made.
  function create() {
    clear.mutate(undefined, {
      onSuccess: () => {
        build.mutate(
          { goal, training_days: trainingDays, session_minutes: sessionMinutes },
          { onSuccess: (result) => onStarted(result.job_id) },
        );
      },
    });
  }

  return (
    <View style={styles.wrap}>
      <Text style={[Type.label, { color: p.muted }]}>Your goal</Text>
      <Text style={[Type.heading, { color: p.textStrong }]}>{label}</Text>

      <Dialer label="Days a week" value={trainingDays} min={2} max={6} step={1} unit="days" onChange={setTrainingDays} disabled={working || busy} />
      <Dialer label="Minutes per session" value={sessionMinutes} min={15} max={60} step={5} unit="min" onChange={setSessionMinutes} disabled={working || busy} />

      {clear.isError || build.isError ? <Text style={[Type.small, { color: '#B42318' }]}>Could not start the timetable. Try again in a moment.</Text> : null}

      <Pressable accessibilityRole="button" disabled={working || busy} onPress={create} style={[styles.primary, { backgroundColor: '#F54B64', opacity: working || busy ? 0.5 : 1 }]}>
        {working ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[Type.label, { color: '#FFFFFF' }]}>{busy ? 'A timetable is being made' : 'Create my timetable'}</Text>}
      </Pressable>
    </View>
  );
}

// A dialer: a value with − and + buttons, limited to a range and moved in steps.
function Dialer({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (next: number) => void;
  disabled: boolean;
}) {
  const p = usePalette();
  return (
    <View style={[styles.dialer, { backgroundColor: p.card, borderColor: p.border }]}>
      <Text style={[Type.label, { color: p.muted }]}>{label}</Text>
      <View style={styles.dialerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Less ${label}`}
          disabled={disabled || value <= min}
          onPress={() => onChange(Math.max(min, value - step))}
          style={[styles.dialerBtn, { borderColor: p.border, opacity: disabled || value <= min ? 0.4 : 1 }]}>
          <Ionicons name="remove" size={22} color={p.text} />
        </Pressable>
        <View style={styles.dialerValue}>
          <Text style={[Type.heading, { color: p.textStrong }]}>{value}</Text>
          <Text style={[Type.small, { color: p.muted }]}>{unit}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More ${label}`}
          disabled={disabled || value >= max}
          onPress={() => onChange(Math.min(max, value + step))}
          style={[styles.dialerBtn, { borderColor: p.border, backgroundColor: '#F54B64', opacity: disabled || value >= max ? 0.4 : 1 }]}>
          <Ionicons name="add" size={22} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingBottom: 4, gap: 8 },
  dialer: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, gap: 4 },
  dialerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dialerBtn: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dialerValue: { alignItems: 'center', minWidth: 90 },
  primary: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
});
