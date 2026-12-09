import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { tapSelection } from '@shared/lib';
import { useFormColors, type FormColors } from '@shared/ui/theme/form-colors';

import type { FamilyDetailDraft, FamilyCertainty, RelationAnswerStatus } from '@entities/onboarding';

// One row per saved family condition: how sure the person is, and at what age it started (optional).
// The answers are the person's own; nothing here is inferred from the relative or the condition.
export interface FamilyDetailRow {
  key: string;
  relationLabel: string;
  conditionLabel: string;
}

const ANSWER_OPTIONS: { value: RelationAnswerStatus; label: string }[] = [
  { value: 'no_known_history', label: 'No known history' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

// For a relative with no condition listed: the person's answer about that relative. Shown only for relatives without conditions.
export function FamilyRelationAnswers({
  relations,
  answers,
  onChange,
}: {
  relations: { relation: string; label: string }[];
  answers: Record<string, RelationAnswerStatus | null>;
  onChange: (relation: string, status: RelationAnswerStatus | null) => void;
}) {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (relations.length === 0) return null;
  return (
    <View style={styles.box}>
      {relations.map((row) => {
        const current = answers[row.relation] ?? null;
        return (
          <View key={row.relation} style={styles.row}>
            <Text style={styles.title}>{row.label}</Text>
            <View style={styles.segment}>
              {ANSWER_OPTIONS.map((option) => {
                const selected = current === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      tapSelection();
                      onChange(row.relation, selected ? null : option.value);
                    }}
                    style={[styles.segmentItem, selected && styles.segmentItemSelected]}>
                    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const CERTAINTY_OPTIONS: { value: FamilyCertainty; label: string }[] = [
  { value: 'known', label: 'Known' },
  { value: 'suspected', label: 'Suspected' },
  { value: 'unsure', label: 'Not sure' },
];

export function FamilyDetailsSection({
  rows,
  details,
  onChange,
}: {
  rows: FamilyDetailRow[];
  details: Record<string, FamilyDetailDraft>;
  onChange: (key: string, patch: Partial<FamilyDetailDraft>) => void;
}) {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (rows.length === 0) return null;

  return (
    <View style={styles.box}>
      <Text style={styles.help}>For each one, say how sure you are and, if you know it, the age when it started.</Text>
      {rows.map((row) => {
        const detail = details[row.key] ?? { certainty: null, age: '' };
        return (
          <View key={row.key} style={styles.row}>
            <Text style={styles.title} numberOfLines={2}>
              {row.relationLabel}, {row.conditionLabel}
            </Text>
            <View style={styles.segment}>
              {CERTAINTY_OPTIONS.map((option) => {
                const selected = detail.certainty === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      tapSelection();
                      // Tapping the selected answer again clears it.
                      onChange(row.key, { certainty: selected ? null : option.value });
                    }}
                    style={[styles.segmentItem, selected && styles.segmentItemSelected]}>
                    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={detail.age}
              onChangeText={(text) => onChange(row.key, { age: text.replace(/[^0-9]/g, '').slice(0, 3) })}
              keyboardType="number-pad"
              placeholder="Age when it started (optional)"
              placeholderTextColor={colors.placeholder}
              maxLength={3}
              accessibilityLabel={`Age when ${row.relationLabel} ${row.conditionLabel} started`}
              style={styles.input}
            />
          </View>
        );
      })}
    </View>
  );
}

const createStyles = (colors: FormColors) => StyleSheet.create({
  box: { gap: 10 },
  help: { fontFamily: 'Poppins_400Regular', fontSize: 12, lineHeight: 18, color: colors.muted },
  row: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.card, padding: 12, gap: 8 },
  title: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.onSoft },
  segment: { flexDirection: 'row', gap: 6 },
  segmentItem: { flex: 1, height: 32, borderRadius: 999, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  segmentItemSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  segmentText: { fontFamily: 'Poppins_500Medium', fontSize: 12, color: colors.muted },
  segmentTextSelected: { color: colors.accent },
  input: { height: 40, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, fontFamily: 'Poppins_400Regular', fontSize: 13, color: colors.text },
});
