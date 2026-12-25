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

// The same confirmation choices as the medical history's "Who confirmed this?".
const CERTAINTY_OPTIONS: { value: FamilyCertainty; label: string }[] = [
  { value: 'self_reported', label: 'Self-reported' },
  { value: 'clinician_confirmed', label: 'Confirmed by a doctor' },
  { value: 'suspected', label: 'Suspected, not confirmed' },
  { value: 'historical', label: 'In the past' },
];

// The optional answer for one condition of one relative: how sure the person is, and the age it started. Both are optional.
export function FamilyConditionDetail({
  relation,
  label,
  detail,
  onChange,
}: {
  relation: string;
  label: string;
  detail: FamilyDetailDraft;
  onChange: (patch: Partial<FamilyDetailDraft>) => void;
}) {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.detail}>
      <Text style={styles.conditionName}>{label}</Text>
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
                onChange({ certainty: selected ? null : option.value });
              }}
              style={[styles.option, selected && styles.optionSelected]}>
              <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        value={detail.age}
        onChangeText={(text) => onChange({ age: text.replace(/[^0-9]/g, '').slice(0, 3) })}
        keyboardType="number-pad"
        placeholder="Age when it started (optional)"
        placeholderTextColor={colors.placeholder}
        maxLength={3}
        accessibilityLabel={`Age when ${relation} ${label} started`}
        style={styles.age}
      />
    </View>
  );
}

export function FamilyRelationCard({
  relation,
  conditions,
  details,
  answer,
  onOpen,
  onAnswer,
  onDetail,
  onRemove,
}: {
  relation: string;
  conditions: FamilyCardCondition[];
  details: Record<string, FamilyDetailDraft>;
  answer: RelationAnswerStatus | null;
  onOpen: () => void;
  onAnswer: (status: RelationAnswerStatus | null) => void;
  onDetail: (key: string, patch: Partial<FamilyDetailDraft>) => void;
  // Only for a relative the person added: removes them with their conditions.
  onRemove?: () => void;
}) {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const hasConditions = conditions.length > 0;

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${relation} medical history`} onPress={onOpen} style={styles.header}>
        <Text style={styles.relation}>{relation}</Text>
        <Ionicons name="add" size={18} color={colors.accent} />
      </Pressable>

      {hasConditions ? (
        conditions.map((condition) => (
          <FamilyConditionDetail
            key={condition.key}
            relation={relation}
            label={condition.label}
            detail={details[condition.key] ?? { certainty: null, age: '' }}
            onChange={(patch) => onDetail(condition.key, patch)}
          />
        ))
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
      {onRemove ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${relation}`} onPress={onRemove} style={styles.remove}>
          <Text style={styles.removeText}>Remove this relative</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (colors: FormColors) =>
  StyleSheet.create({
    card: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden' },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, paddingVertical: 12 },
    relation: { flex: 1, fontFamily: 'Poppins_500Medium', fontSize: 14, color: colors.onSoft },
    detail: { gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    conditionName: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.text },
    answer: { gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    remove: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10 },
    removeText: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.muted },
    answerHint: { fontFamily: 'Poppins_400Regular', fontSize: 12, color: colors.muted },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    option: { minHeight: 36, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
    optionSelected: { borderColor: colors.accentFill, backgroundColor: colors.accentFill },
    optionText: { fontFamily: 'Poppins_500Medium', fontSize: 13, color: colors.text },
    optionTextSelected: { fontFamily: 'Poppins_500Medium', color: colors.onAccent },
    age: { height: 40, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 12, fontFamily: 'Poppins_400Regular', fontSize: 13, color: colors.text },
  });
