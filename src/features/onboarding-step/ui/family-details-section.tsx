import { useMemo } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { tapSelection } from '@shared/lib';
import { useFormColors, type FormColors } from '@shared/ui/theme/form-colors';

import type { FamilyCertainty, FamilyDetailDraft, RelationAnswerStatus } from '@entities/onboarding';

// One card per relative. The card holds everything the person said about that relative: the conditions they had (opened
// from the header), each condition's certainty and start age, or, when there is no condition, the answer for that relative.
// Every answer is the person's own; nothing here is inferred.
export interface FamilyCardCondition {
  key: string;
  label: string;
}

const ANSWER_OPTIONS: { value: RelationAnswerStatus; label: string }[] = [
  { value: 'no_known_history', label: 'No known history' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

const CERTAINTY_OPTIONS: { value: FamilyCertainty; label: string }[] = [
  { value: 'known', label: 'Known' },
  { value: 'suspected', label: 'Suspected' },
  { value: 'unsure', label: 'Not sure' },
];

export function FamilyRelationCard({
  relation,
  conditions,
  details,
  answer,
  onOpen,
  onAnswer,
  onDetail,
}: {
  relation: string;
  conditions: FamilyCardCondition[];
  details: Record<string, FamilyDetailDraft>;
  answer: RelationAnswerStatus | null;
  onOpen: () => void;
  onAnswer: (status: RelationAnswerStatus | null) => void;
  onDetail: (key: string, patch: Partial<FamilyDetailDraft>) => void;
}) {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const hasConditions = conditions.length > 0;

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${relation} medical history`} onPress={onOpen} style={styles.header}>
        <Text style={styles.relation}>{relation}</Text>
        <Text style={[styles.value, !hasConditions && styles.placeholder]} numberOfLines={1}>
          {hasConditions ? conditions.map((c) => c.label).join(', ') : 'Add tags'}
        </Text>
        <Ionicons name="add" size={18} color={colors.accent} />
      </Pressable>

      {hasConditions ? (
        conditions.map((condition) => {
          const detail = details[condition.key] ?? { certainty: null, age: '' };
          return (
            <View key={condition.key} style={styles.detail}>
              <Text style={styles.conditionName}>{condition.label}</Text>
              <View style={styles.options}>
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
                        onDetail(condition.key, { certainty: selected ? null : option.value });
                      }}
                      style={[styles.option, selected && styles.optionSelected]}>
                      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                value={detail.age}
                onChangeText={(text) => onDetail(condition.key, { age: text.replace(/[^0-9]/g, '').slice(0, 3) })}
                keyboardType="number-pad"
                placeholder="Age when it started (optional)"
                placeholderTextColor={colors.placeholder}
                maxLength={3}
                accessibilityLabel={`Age when ${relation} ${condition.label} started`}
                style={styles.age}
              />
            </View>
          );
        })
      ) : (
        <View style={styles.answer}>
          <Text style={styles.answerHint}>Or say what you know about this side of the family</Text>
          <View style={styles.options}>
            {ANSWER_OPTIONS.map((option) => {
              const selected = answer === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    tapSelection();
                    onAnswer(selected ? null : option.value);
                  }}
                  style={[styles.option, selected && styles.optionSelected]}>
                  <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: FormColors) =>
  StyleSheet.create({
    card: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden' },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, paddingVertical: 12 },
    relation: { width: 96, fontFamily: 'Poppins_500Medium', fontSize: 14, color: colors.onSoft },
    value: { flex: 1, fontFamily: 'Poppins_400Regular', fontSize: 13, color: colors.text },
    placeholder: { color: colors.placeholder },
    detail: { gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    conditionName: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.onSoft },
    answer: { gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    answerHint: { fontFamily: 'Poppins_400Regular', fontSize: 12, color: colors.muted },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    option: { minHeight: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
    optionSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    optionText: { fontFamily: 'Poppins_500Medium', fontSize: 12, color: colors.muted },
    optionTextSelected: { color: colors.accent },
    age: { height: 40, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, fontFamily: 'Poppins_400Regular', fontSize: 13, color: colors.text },
  });
