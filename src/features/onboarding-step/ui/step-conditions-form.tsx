import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { tapSelection } from '@shared/lib';
import { useFormColors, type FormColors } from '@shared/ui/theme/form-colors';
import { BottomSheet } from '@shared/ui/bottom-sheet';

import { FAMILY_CONDITION_LABELS, FAMILY_CONDITION_OPTIONS, FAMILY_TAG_BY_LABEL } from '../model/family-conditions';
import { matchConditionLabels } from '../model/condition-search';
import { OTHER_LABEL, OTHER_TEXT_MAX } from '../model/other-conditions';
import { useHistoryDraft } from '../model/use-onboarding-drafts';
import type { HistoryInput } from '../model/onboarding.types';
import type { HistoryDraft } from '@entities/onboarding';
import { MedicationsSection } from './medications-section';
import { FamilyDetailsSection, FamilyRelationAnswers, type FamilyDetailRow } from './family-details-section';

const RELATION_LABEL: Record<string, string> = { father: 'Father', mother: 'Mother', sibling: 'Sibling', wife: 'Wife' };
const RELATIONS = [
  { key: 'father', label: 'Father' },
  { key: 'mother', label: 'Mother' },
  { key: 'sibling', label: 'Sibling' },
  { key: 'wife', label: 'Wife' },
] as const;
// Age at onset: digits only, and within a plausible range. Anything else is not sent.
const parseAge = (age: string): number | undefined => {
  const value = Number(age);
  return age.length > 0 && Number.isInteger(value) && value >= 0 && value <= 120 ? value : undefined;
};

// The chips match the server's condition tags one to one. 'Other' opens a field for conditions typed by the user.
const CONDITION_CHIPS = ['Diabetes', 'Hypertension', 'Thyroid', 'Heart Disease', 'Kidney Disease', OTHER_LABEL, 'None'];

// Who confirmed the chosen conditions. The person's own answer; the app never decides it.
const VERIFICATION_OPTIONS: { value: HistoryDraft['verification']; label: string }[] = [
  { value: 'self_reported', label: 'Self-reported' },
  { value: 'clinician_confirmed', label: 'Confirmed by a doctor' },
  { value: 'suspected', label: 'Suspected, not confirmed' },
  { value: 'historical', label: 'In the past' },
];

// Server tags for the chips. Typed conditions are sent together as one 'other' item with the names as free text.
const CONDITION_TAG: Record<string, 'diabetes' | 'hypertension' | 'thyroid' | 'cvd' | 'ckd'> = {
  Diabetes: 'diabetes',
  Hypertension: 'hypertension',
  Thyroid: 'thyroid',
  'Heart Disease': 'cvd',
  'Kidney Disease': 'ckd',
};



/**
 * Reovita Step 2 Form: "Medical History"
 * Matches the Figma design:
 * - Conditions: multi-select chip tags with checkmark & "+ More"
 * - Other: text area with character counter (0 / 500)
 * - Meds: search box with suggestions & removable pill tags (e.g. Salbutamol, Cetirizine)
 * - Family: Father, Mother, Sibling(s) rows with tag management
 */
export function StepConditionsForm({
  onChange,
  missing = [],
  onFieldLayout,
}: {
  onChange: (value: HistoryInput | null) => void;
  missing?: string[];
  onFieldLayout?: (name: string, y: number) => void;
}) {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  // Saved selections live in Redux; only the UI-only state stays local.
  const [draft, patchDraft] = useHistoryDraft();
  const selectedConditions = draft.conditions;
  const otherText = draft.otherText;
  const selectedMeds = draft.medications;
  const fatherConditions = draft.father;
  const motherConditions = draft.mother;
  const siblingConditions = draft.sibling;
  const wifeConditions = draft.wife;
  const familyDetails = draft.family_details;

  // The Other field and its chips are shown only while the Other chip is selected.
  const otherSelected = selectedConditions.includes(OTHER_LABEL);
  const [activeFamilyRelation, setActiveFamilyRelation] = useState<'father' | 'mother' | 'sibling' | 'wife' | null>(null);

  // Emit the payload whenever the saved draft changes (also on mount, to restore the step).
  useEffect(() => {
    // Only the server's family conditions are sent; 'None' and anything untracked are dropped.
    // Certainty and age are sent only when the person gave them; they are kept with the condition they describe.
    const familyFor = (relation: string, labels: string[]) =>
      labels
        .map((label) => FAMILY_TAG_BY_LABEL[label])
        .filter((tag): tag is string => Boolean(tag))
        .map((condition) => {
          const detail = familyDetails[`${relation}:${condition}`];
          const certainty = detail?.certainty ?? undefined;
          const age_at_onset = parseAge(detail?.age ?? '');
          return { relation, condition, ...(certainty ? { certainty } : {}), ...(age_at_onset !== undefined ? { age_at_onset } : {}) };
        });
    const familyItems = [
      ...familyFor('father', fatherConditions),
      ...familyFor('mother', motherConditions),
      ...familyFor('sibling', siblingConditions),
      ...familyFor('wife', wifeConditions),
    ];
    // Chips with a server tag are sent as that tag. The typed names go together in one 'other' item,
    // and only while the Other chip is selected.
    const conditionItems: { tag: string; free_text?: string; verification?: string }[] = selectedConditions
      .map((label) => CONDITION_TAG[label])
      .filter((tag): tag is (typeof CONDITION_TAG)[string] => Boolean(tag))
      .map((tag) => ({ tag, verification: draft.verification }));
    if (otherSelected && otherText.trim().length > 0) {
      conditionItems.push({ tag: 'other', free_text: otherText.trim(), verification: draft.verification });
    }

    onChange({
      // Sent whenever a chip is selected. "None" sends an empty list, which removes the conditions saved before.
      conditions: selectedConditions.length > 0 ? { items: conditionItems } : undefined,
      // Always sent once the step has loaded, so a medicine the user removed is deleted on the server.
      // The id makes the server update this row instead of adding another. An empty ingredient list is sent as it is:
      // it means "not matched", and the server never guesses ingredients from the name.
      medications: selectedMeds.map((m) => ({
        id: m.id,
        name: m.name,
        dose: m.dose.trim(),
        schedule_times: m.schedule_times,
        ingredient_ids: m.ingredient_ids,
        use_status: m.use_status,
        purpose: m.purpose.trim(),
      })),
      // Always sent once the step has loaded, so an empty list clears entries the user removed (for example "None").
      // The answers only count for relatives with no condition listed; a relative with conditions sends none.
      family_history: {
        items: familyItems,
        relation_answers: RELATIONS.filter((r) => draft[r.key].length === 0 && draft.relation_answers[r.key]).map((r) => ({
          relation: r.key,
          status: draft.relation_answers[r.key] as string,
        })),
      },
    });
  }, [draft, onChange]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasRealCondition = selectedConditions.some((c) => c !== 'None');

  // One row per saved family condition, in relative order.
  const familyRows: FamilyDetailRow[] = (['father', 'mother', 'sibling', 'wife'] as const).flatMap((relation) => {
    const labels = draft[relation];
    return labels
      .map((label) => FAMILY_TAG_BY_LABEL[label])
      .filter((tag): tag is string => Boolean(tag))
      .map((tag) => ({ key: `${relation}:${tag}`, relationLabel: RELATION_LABEL[relation], conditionLabel: FAMILY_CONDITION_LABELS[tag] ?? tag }));
  });

  const [conditionQuery, setConditionQuery] = useState('');

  const toggleCondition = (item: string) => {
    tapSelection();
    let next: string[];
    if (item === 'None') {
      next = selectedConditions.includes('None') ? [] : ['None'];
    } else {
      const withoutNone = selectedConditions.filter((c) => c !== 'None');
      next = withoutNone.includes(item) ? withoutNone.filter((c) => c !== item) : [...withoutNone, item];
    }
    // Turning Other off (or choosing None) also removes the typed conditions.
    if (next.includes(OTHER_LABEL)) {
      patchDraft({ conditions: next });
    } else {
      patchDraft({ conditions: next, otherText: '' });
    }
  };

  const toggleFamilyCondition = (cond: string) => {
    tapSelection();
    if (activeFamilyRelation === null) return;
    const current = draft[activeFamilyRelation];
    const next = current.includes(cond)
      ? current.filter((c) => c !== cond)
      : cond === 'None'
      ? ['None']
      : [...current.filter((c) => c !== 'None'), cond];
    const patch: Partial<typeof draft> =
      activeFamilyRelation === 'father'
        ? { father: next }
        : activeFamilyRelation === 'mother'
        ? { mother: next }
        : activeFamilyRelation === 'sibling'
        ? { sibling: next }
        : { wife: next };
    patchDraft(patch);
  };

  return (
    <View style={styles.container}>
      {/* 1. Conditions Section */}
      <View style={[styles.section, missing.includes('conditions') && styles.blockError]} onLayout={(e) => onFieldLayout?.('conditions', e.nativeEvent.layout.y)}>
        <Text style={styles.sectionLabel}>Conditions</Text>
        {/* Search: matches are offered as chips to confirm. A phrase with no match can be kept as an Other condition, in the person's own words. */}
        <View style={styles.searchBox}>
          <TextInput
            value={conditionQuery}
            onChangeText={(text) => setConditionQuery(text.slice(0, 60))}
            placeholder="Search a condition, e.g. sugar or BP"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Search a condition"
            style={styles.searchInput}
          />
          {conditionQuery.trim().length >= 2 ? (
            <View style={styles.chipsWrap}>
              {matchConditionLabels(conditionQuery).map((label) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  onPress={() => {
                    toggleCondition(label);
                    setConditionQuery('');
                  }}
                  style={styles.chip}>
                  <Text style={styles.chipText}>{label}</Text>
                </Pressable>
              ))}
              {matchConditionLabels(conditionQuery).length === 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const phrase = conditionQuery.trim();
                    const joined = otherText.trim() ? `${otherText.trim()}, ${phrase}` : phrase;
                    if (!selectedConditions.includes(OTHER_LABEL)) toggleCondition(OTHER_LABEL);
                    patchDraft({ otherText: joined.slice(0, OTHER_TEXT_MAX) });
                    setConditionQuery('');
                  }}
                  style={styles.chip}>
                  <Text style={styles.chipText}>Add &quot;{conditionQuery.trim()}&quot; as Other</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
        <View style={styles.chipsWrap}>
          {CONDITION_CHIPS.map((item) => {
            const isSelected = selectedConditions.includes(item);
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => toggleCondition(item)}
                style={[styles.chip, isSelected && styles.chipSelected]}>
                {isSelected && (
                  <Ionicons name="checkmark" size={13} color={colors.onSoft} style={styles.chipCheck} />
                )}
                <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {hasRealCondition ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Who confirmed this?</Text>
          <View style={styles.chipsWrap}>
            {VERIFICATION_OPTIONS.map((option) => {
              const isSelected = draft.verification === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    tapSelection();
                    patchDraft({ verification: option.value });
                  }}
                  style={[styles.chip, isSelected && styles.chipSelected]}>
                  <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* 2. Other conditions: shown only while the Other chip is selected. Free text, written as the user likes. */}
      {otherSelected ? (
        <View style={styles.section} onLayout={(e) => onFieldLayout?.('other', e.nativeEvent.layout.y)}>
          <Text style={styles.sectionLabel}>Other</Text>
          <View style={styles.otherBox}>
            <TextInput
              autoFocus={otherText.length === 0}
              value={otherText}
              onChangeText={(text) => patchDraft({ otherText: text.slice(0, OTHER_TEXT_MAX) })}
              maxLength={OTHER_TEXT_MAX}
              multiline
              textAlignVertical="top"
              placeholder="Describe any other condition, in your own words"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Other conditions"
              style={styles.otherInput}
            />
            <Text style={styles.otherCounter}>
              {otherText.length} / {OTHER_TEXT_MAX}
            </Text>
          </View>
        </View>
      ) : null}

      {/* 3. Meds Section */}
      <View style={styles.section} onLayout={(e) => onFieldLayout?.('meds', e.nativeEvent.layout.y)}>
        <Text style={styles.sectionLabel}>Meds</Text>
        <MedicationsSection
          medications={selectedMeds}
          none={draft.noMedications === true}
          // Adding a medicine takes the "none" answer back; saying "none" is only possible with an empty list.
          onChange={(medications) => patchDraft({ medications, ...(medications.length > 0 ? { noMedications: false } : {}) })}
          onNoneChange={(noMedications) => patchDraft({ noMedications })}
        />
      </View>

      {/* 4. Family Section */}
      <View style={styles.section} onLayout={(e) => onFieldLayout?.('family', e.nativeEvent.layout.y)}>
        <Text style={styles.sectionLabel}>Family medical history</Text>
        <Text style={styles.sectionHelp}>
          Health conditions that run in your close family, such as diabetes, heart disease or high blood pressure. Tap a row and choose what they had, if anything.
        </Text>
        <View style={styles.familyCard}>
          {/* Father Row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit Father medical history"
            onPress={() => setActiveFamilyRelation('father')}
            style={styles.familyRow}>
            <Text style={styles.familyRelation}>Father</Text>
            <View style={styles.familyValueCol}>
              <Text
                style={[
                  styles.familyTagsText,
                  fatherConditions.length === 0 && styles.familyPlaceholderText,
                ]}>
                {fatherConditions.length > 0 ? fatherConditions.join(', ') : 'Add tags'}
              </Text>
            </View>
            <Ionicons name="add" size={18} color={colors.accent} style={styles.familyAddIcon} />
          </Pressable>

          <View style={styles.familyDivider} />

          {/* Mother Row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit Mother medical history"
            onPress={() => setActiveFamilyRelation('mother')}
            style={styles.familyRow}>
            <Text style={styles.familyRelation}>Mother</Text>
            <View style={styles.familyValueCol}>
              <Text
                style={[
                  styles.familyTagsText,
                  motherConditions.length === 0 && styles.familyPlaceholderText,
                ]}>
                {motherConditions.length > 0 ? motherConditions.join(', ') : 'Add tags'}
              </Text>
            </View>
            <Ionicons name="add" size={18} color={colors.accent} style={styles.familyAddIcon} />
          </Pressable>

          <View style={styles.familyDivider} />

          {/* Sibling(s) Row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit Sibling medical history"
            onPress={() => setActiveFamilyRelation('sibling')}
            style={styles.familyRow}>
            <Text style={styles.familyRelation}>Sibling(s)</Text>
            <View style={styles.familyValueCol}>
              <Text
                style={[
                  styles.familyTagsText,
                  siblingConditions.length === 0 && styles.familyPlaceholderText,
                ]}>
                {siblingConditions.length > 0 ? siblingConditions.join(', ') : 'Add tags'}
              </Text>
            </View>
            <Ionicons name="add" size={18} color={colors.accent} style={styles.familyAddIcon} />
          </Pressable>

          <View style={styles.familyDivider} />

          {/* Wife Row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit Wife medical history"
            onPress={() => setActiveFamilyRelation('wife')}
            style={styles.familyRow}>
            <Text style={styles.familyRelation}>Wife</Text>
            <View style={styles.familyValueCol}>
              <Text
                style={[
                  styles.familyTagsText,
                  wifeConditions.length === 0 && styles.familyPlaceholderText,
                ]}>
                {wifeConditions.length > 0 ? wifeConditions.join(', ') : 'Add tags'}
              </Text>
            </View>
            <Ionicons name="add" size={18} color={colors.accent} style={styles.familyAddIcon} />
          </Pressable>
        </View>
      </View>

      {/* Modal / Sheet for Family Condition Selection */}
      <FamilyRelationAnswers
        relations={RELATIONS.filter((r) => draft[r.key].length === 0).map((r) => ({ relation: r.key, label: r.label }))}
        answers={draft.relation_answers}
        onChange={(relation, status) => patchDraft({ relation_answers: { ...draft.relation_answers, [relation]: status } })}
      />

      <FamilyDetailsSection
        rows={familyRows}
        details={familyDetails}
        onChange={(key, patch) => patchDraft({ family_details: { ...familyDetails, [key]: { certainty: familyDetails[key]?.certainty ?? null, age: familyDetails[key]?.age ?? '', ...patch } } })}
      />

      <BottomSheet visible={activeFamilyRelation !== null} onClose={() => setActiveFamilyRelation(null)}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeFamilyRelation === 'father'
                  ? 'Father\'s Health'
                  : activeFamilyRelation === 'mother'
                  ? 'Mother\'s Health'
                  : activeFamilyRelation === 'wife'
                  ? "Wife's Health"
                  : 'Sibling(s) Health'}
              </Text>
              <Pressable
                onPress={() => setActiveFamilyRelation(null)}
                hitSlop={8}
                style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            <View style={styles.modalChipsWrap}>
              {FAMILY_CONDITION_OPTIONS.map((cond) => {
                const currentList =
                  activeFamilyRelation === 'father'
                    ? fatherConditions
                    : activeFamilyRelation === 'mother'
                    ? motherConditions
                    : activeFamilyRelation === 'wife'
                    ? wifeConditions
                    : siblingConditions;
                const isSelected = currentList.includes(cond);
                return (
                  <Pressable
                    key={cond}
                    onPress={() => toggleFamilyCondition(cond)}
                    style={[styles.modalChip, isSelected && styles.modalChipSelected]}>
                    {isSelected && (
                      <Ionicons name="checkmark" size={13} color={colors.onSoft} style={styles.chipCheck} />
                    )}
                    <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                      {cond}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => setActiveFamilyRelation(null)}
              style={styles.modalDoneBtn}>
              <Text style={styles.modalDoneBtnText}>Done</Text>
            </Pressable>
          </View>
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: FormColors) =>
  StyleSheet.create({
  container: {
    gap: 28,
    position: 'relative',
  },
  section: {
    gap: 12,
  },
  blockError: { borderWidth: 1.5, borderColor: colors.error, borderRadius: 14, padding: 10 },
  sectionHelp: { fontFamily: 'Poppins_400Regular', fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: -4, marginBottom: 8 },
  sectionLabel: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 14,
    color: colors.text,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  searchBox: { gap: 8 },
  searchInput: { height: 40, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, fontFamily: 'Poppins_400Regular', fontSize: 14, color: colors.text },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  chipCheck: {
    marginRight: 4,
  },
  chipText: {
    fontFamily: 'Poppins_400Regular',
    fontSize: 14,
    color: colors.muted,
  },
  chipTextSelected: {
    fontFamily: 'Poppins_500Medium',
    color: colors.onSoft,
  },

  /* Meds Box */
  medsBox: {
    gap: 10,
    position: 'relative',
    zIndex: 60,
    elevation: 60,
    overflow: 'visible',
  },
  otherBox: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.card, padding: 12, gap: 6 },
  otherInput: { minHeight: 96, fontFamily: 'Poppins_400Regular', fontSize: 14, color: colors.text, padding: 0 },
  otherCounter: { alignSelf: 'flex-end', fontFamily: 'Poppins_400Regular', fontSize: 11, color: colors.placeholder },
  medSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
  },
  searchIcon: {
    marginRight: 8,
  },
  medSearchInput: {
    flex: 1,
    fontFamily: 'Poppins_400Regular',
    fontSize: 13,
    color: colors.text,
    padding: 0,
  },
  dropdownChevron: {
    padding: 4,
  },
  // Overlay under the search bar: it floats over the content below and does not push it down.
  dropdownBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    elevation: 50,
  },
  // In the page flow under the search box (not floating), so it never covers the sections below.
  suggestionsDropdown: {
    maxHeight: 220,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceAlt,
  },
  suggestionText: {
    fontFamily: 'Poppins_400Regular',
    fontSize: 13,
    color: colors.text,
  },
  addCustomMedText: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 13,
    color: colors.accent,
  },
  selectedMedsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  medTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  medTagText: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 13,
    color: colors.onSoft,
  },
  medCard: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.card, padding: 12, gap: 8 },
  medCardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  medDoseInput: {
    height: 40,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontFamily: 'Poppins_400Regular',
    fontSize: 13,
    color: colors.text,
  },
  medTimesLabel: { fontFamily: 'Poppins_400Regular', fontSize: 12, color: colors.placeholder },
  timeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  timeTagText: { fontFamily: 'Poppins_500Medium', fontSize: 12, color: colors.onSoft },
  timeAdder: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeInput: {
    width: 76,
    height: 30,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    fontFamily: 'Poppins_400Regular',
    fontSize: 12,
    color: colors.text,
  },
  timeAddBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' },
  suggestionForm: { fontFamily: 'Poppins_400Regular', fontSize: 11, color: colors.placeholder },
  searchingText: { fontFamily: 'Poppins_400Regular', fontSize: 12, color: colors.placeholder, paddingHorizontal: 14, paddingVertical: 8 },
  medTagClose: {
    marginLeft: 2,
  },

  /* Family Card */
  familyCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  familyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  familyRelation: {
    width: 104,
    fontFamily: 'Poppins_500Medium',
    fontSize: 13,
    color: colors.text,
  },
  familyValueCol: {
    flex: 1,
    paddingHorizontal: 8,
  },
  familyTagsText: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 12,
    color: colors.accent,
  },
  familyPlaceholderText: {
    fontFamily: 'Poppins_400Regular',
    color: colors.placeholder,
  },
  familyAddIcon: {
    marginLeft: 'auto',
  },
  familyDivider: {
    height: 1,
    backgroundColor: colors.surfaceAlt,
  },

  /* Modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.card,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    gap: 16,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontFamily: 'Poppins_600SemiBold',
    fontSize: 16,
    color: colors.text,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalContent: {
    gap: 16,
  },
  modalChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 8,
  },
  modalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  modalChipSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  modalDoneBtn: {
    height: 48,
    borderRadius: 999,
    backgroundColor: colors.accentFill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  modalDoneBtnText: {
    fontFamily: 'Poppins_600SemiBold',
    fontSize: 15,
    color: colors.onAccent,
  },
});
