import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { DietaryPlanAnswers } from '@entities/calorie-tracker';
import { usePalette } from '@shared/ui/theme';

import { DIETS, FOCUSES, GOALS } from './goal-quiz';
import { TrackerHeader } from './tracker-header';

// The question each setting belongs to in the quiz, so an edit opens on the right slide.
const STEP = { goal: 0, diet: 1, focus: 2 } as const;

// The plan settings: the answers the plan was made from, each with a pencil to change it. Changing one opens the quiz on that question.
export function PlanSettings({ answers, onEdit, onBack }: { answers: DietaryPlanAnswers | null; onEdit: (step: number) => void; onBack: () => void }) {
  const p = usePalette();
  const rows = [
    { key: 'goal', title: 'Goal', value: GOALS.find((g) => g.value === answers?.goal)?.label, step: STEP.goal },
    { key: 'diet', title: 'Diet', value: DIETS.find((d) => d.value === answers?.diet_type)?.label, step: STEP.diet },
    { key: 'focus', title: 'What you want to accomplish', value: FOCUSES.find((f) => f.value === answers?.focus)?.label, step: STEP.focus },
  ];

  return (
    <ScrollView style={{ backgroundColor: p.bg }} contentContainerStyle={styles.page}>
      <TrackerHeader title="Plan settings" onBack={onBack} />
      <Text style={[styles.hint, { color: p.muted }]}>Change an answer and a new plan is worked out from it.</Text>
      <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
        {rows.map((row, index) => (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${row.title}`}
            onPress={() => onEdit(row.step)}
            style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.label, { color: p.muted }]}>{row.title}</Text>
              <Text style={[styles.value, { color: p.text }]}>{row.value ?? 'Not set yet'}</Text>
            </View>
            <View style={[styles.edit, { borderColor: p.border }]}>
              <Ionicons name="pencil-outline" size={18} color={p.accent} />
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 16, paddingBottom: 40 },
  hint: { fontSize: 14, marginTop: -6 },
  card: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 12 },
  label: { fontSize: 13, fontWeight: '600' },
  value: { fontSize: 16, fontWeight: '600' },
  edit: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
