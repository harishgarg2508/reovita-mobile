import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState, type ElementRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Linking,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { newId, tapSelection } from '@shared/lib';
import { useFormColors, type FormColors } from '@shared/ui/theme/form-colors';
import { BottomSheet } from '@shared/ui/bottom-sheet';

import {
  FAMILY_CONDITION_LABELS,
  FAMILY_TAG_BY_LABEL,
  familyLibraryCode,
  familyLibraryLabel,
  familyTypedLabel,
  familyTypedText,
  isFamilyLibraryLabel,
  isFamilyTypedLabel,
} from '../model/family-conditions';
import { useConditionLibrary, useConditionLibraryGroups, type ConditionLibraryItem } from '../model/use-condition-library';
import { useDebouncedValue } from '@shared/lib/use-debounced-value';
import { OTHER_LABEL, OTHER_TEXT_MAX } from '../model/other-conditions';
import { useHistoryDraft } from '../model/use-onboarding-drafts';
import type { HistoryInput } from '../model/onboarding.types';
import type { ConditionVerification, HistoryDraft } from '@entities/onboarding';
import { MedicationsSection } from './medications-section';
import { FamilyRelationCard } from './family-details-section';

// A relative the person names (relation other). Up to this many; each is keyed custom:<id> in the form.
const MAX_CUSTOM_RELATIONS = 3;
// The server's relation for a form key: a fixed relative as it is, a named one as other with its name.
const relationFieldsOf = (key: string, customs: { id: string; name: string }[]) => {
  if (!key.startsWith('custom:')) return { relation: key };
  const found = customs.find((c) => c.id === key.slice(7));
  return { relation: 'other', relation_label: found?.name ?? '' };
};
const RELATIONS = [
  { key: 'father', label: 'Father' },
  { key: 'mother', label: 'Mother' },
  { key: 'sibling', label: 'Sibling(s)' },
  { key: 'wife', label: 'Wife' },
] as const;
// Age at onset: digits only, and within a plausible range. Anything else is not sent.
const parseAge = (age: string): number | undefined => {
  const value = Number(age);
  return age.length > 0 && Number.isInteger(value) && value >= 0 && value <= 120 ? value : undefined;
};

// The chips match the server's condition tags one to one. 'Other' opens a field for conditions typed by the user.

// Who confirmed the chosen conditions. The person's own answer; the app never decides it.
const VERIFICATION_OPTIONS: { value: ConditionVerification; label: string }[] = [
  { value: 'self_reported', label: 'Self-reported' },
  { value: 'clinician_confirmed', label: 'Confirmed by a doctor' },
  { value: 'suspected', label: 'Suspected, not confirmed' },
  { value: 'historical', label: 'In the past' },
];

const CHIP_FADE_MS = 180;

// 0 → 1 over CHIP_FADE_MS while `on` is true, and back to 0 when it turns off.
function useFadeValue(on: boolean) {
  const [fade] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    Animated.timing(fade, { toValue: on ? 1 : 0, duration: CHIP_FADE_MS, useNativeDriver: false }).start();
  }, [on, fade]);
  return fade;
}

// A condition block that fades its background in when it is the newly added one. Its padding is the same in both states,
// so highlighting never moves the content.
function FadeHighlight({
  on,
  colors,
  style,
  onLayout,
  children,
}: {
  on: boolean;
  colors: FormColors;
  style: ViewStyle;
  onLayout?: (e: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const fade = useFadeValue(on);
  const backgroundColor = fade.interpolate({ inputRange: [0, 1], outputRange: ['transparent', colors.accentSoft] });
  return (
    <Animated.View style={[style, { backgroundColor }]} onLayout={onLayout}>
      {children}
    </Animated.View>
  );
}

// One answer chip. Its colours fade between the two states. The border stays 1px in both, so a chip never grows or shifts when it is picked.
function FadeChip({
  label,
  selected,
  colors,
  chipStyle,
  textStyle,
  onPress,
}: {
  label: string;
  selected: boolean;
  colors: FormColors;
  chipStyle: ViewStyle;
  textStyle: TextStyle;
  onPress: () => void;
}) {
  const fade = useFadeValue(selected);
  const backgroundColor = fade.interpolate({ inputRange: [0, 1], outputRange: [colors.card, colors.accentFill] });
  const borderColor = fade.interpolate({ inputRange: [0, 1], outputRange: ['#B9AE97', colors.accentFill] });
  const textColor = fade.interpolate({ inputRange: [0, 1], outputRange: [colors.text, colors.onAccent] });
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress}>
      <Animated.View style={[chipStyle, { backgroundColor, borderColor }]}>
        <Animated.Text style={[textStyle, { color: textColor }]}>{label}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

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
  onSearchOpenChange,
  onRevealField,
}: {
  onChange: (value: HistoryInput | null) => void;
  missing?: string[];
  onFieldLayout?: (name: string, y: number) => void;
  // Tells the screen when the search list is open, so the page can stop scrolling and the list keeps the scroll.
  onSearchOpenChange?: (open: boolean) => void;
  // Scrolls the page to a field registered with onFieldLayout. Brings a newly picked condition into view.
  onRevealField?: (name: string) => void;
}) {
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  // Saved selections live in Redux; only the UI-only state stays local.
  const [draft, patchDraft] = useHistoryDraft();
  const selectedConditions = draft.conditions;
  // Drafts saved before this field existed have no value; default to empty.
  const otherText = draft.otherText ?? '';
  // Approved library conditions picked by the person, each saved as its own item. Drafts from before this had none.
  const libraryPicks = draft.libraryPicks ?? [];
  const verifications = draft.verifications ?? {};
  const ages = draft.ages ?? {};
  const selectedMeds = draft.medications;
  // Every relative in one list: the four fixed ones, then the ones the person named.
  const customRelations = draft.custom_relations ?? [];
  const customFamily = draft.custom_family ?? {};
  const allRelations: { key: string; label: string }[] = [
    ...RELATIONS.map((r) => ({ key: r.key as string, label: r.label as string })),
    ...customRelations.map((c) => ({ key: `custom:${c.id}`, label: c.name })),
  ];
  // The conditions a relative has, whichever list holds them.
  const listFor = (key: string): string[] => (key.startsWith('custom:') ? (customFamily[key.slice(7)] ?? []) : ((draft[key as 'father' | 'mother' | 'sibling' | 'wife'] ?? []) as string[]));
  // The patch that stores a relative's conditions.
  const listPatch = (key: string, next: string[]): Partial<HistoryDraft> =>
    key.startsWith('custom:') ? { custom_family: { ...customFamily, [key.slice(7)]: next } } : ({ [key]: next } as Partial<HistoryDraft>);
  // Drafts saved before these fields existed have no value for them; default to empty so older drafts still open.
  const familyDetails = draft.family_details ?? {};
  const relationAnswers = draft.relation_answers ?? {};

  // The Other field and its chips are shown only while the Other chip is selected.
  const otherSelected = selectedConditions.includes(OTHER_LABEL);
  const [activeFamilyRelation, setActiveFamilyRelation] = useState<string | null>(null);
  // The name box for a relative the person adds with Other relation.
  const [addingRelation, setAddingRelation] = useState(false);
  const [relationName, setRelationName] = useState('');
  const [relationError, setRelationError] = useState<string | null>(null);
  const [familySearch, setFamilySearch] = useState('');
  // The list of conditions opens when the search is tapped, and closes when the drawer closes.
  const [familyListOpen, setFamilyListOpen] = useState(false);
  // The info sheet lists every approved entry in the library, with the family question asked for it, paged as the person scrolls.
  const [libraryInfoOpen, setLibraryInfoOpen] = useState(false);
  const libraryAll = useConditionLibrary('');
  const { height: windowHeight } = useWindowDimensions();

  // Emit the payload whenever the saved draft changes (also on mount, to restore the step).
  useEffect(() => {
    // Only the server's family conditions are sent; 'None' and anything untracked are dropped.
    // Certainty and age are sent only when the person gave them; they are kept with the condition they describe.
    // A library pick is sent as its approved code; the server keeps its name with it.
    // A typed name is sent as free text under 'other'. The server keeps it as typed.
    const familyFor = (relationKey: string, labels: string[]) =>
      labels.flatMap((label) => {
        const isLibrary = isFamilyLibraryLabel(label);
        const isTyped = isFamilyTypedLabel(label);
        if (!isLibrary && !isTyped && !FAMILY_TAG_BY_LABEL[label]) return [];
        const key = `${relationKey}:${isLibrary || isTyped ? label : FAMILY_TAG_BY_LABEL[label]}`;
        const detail = familyDetails[key];
        const certainty = detail?.certainty ?? undefined;
        const age_at_onset = parseAge(detail?.age ?? '');
        const target = isLibrary
          ? { library_code: familyLibraryCode(label) }
          : isTyped
          ? { condition: 'other', free_text: familyTypedText(label) }
          : { condition: FAMILY_TAG_BY_LABEL[label] };
        return [{ ...relationFieldsOf(relationKey, customRelations), ...target, ...(certainty ? { certainty } : {}), ...(age_at_onset !== undefined ? { age_at_onset } : {}) }];
      });
    const familyItems = allRelations.flatMap((r) => familyFor(r.key, listFor(r.key)));
    // Each condition is one item with its own confirmation: a coded chip by its tag, a library pick as lib:<code>.
    // The typed names go together in one 'other' item, and only while the Other chip is selected.
    const confirmedAs = (key: string) => verifications[key] ?? 'self_reported';
    const conditionItems: { tag: string; free_text?: string; verification: ConditionVerification; age_at_onset: number | null }[] = [
      ...selectedConditions
        .map((label) => CONDITION_TAG[label])
        .filter((tag): tag is (typeof CONDITION_TAG)[string] => Boolean(tag))
        .map((tag) => ({ tag, verification: confirmedAs(tag), age_at_onset: ages[tag] ?? null })),
      ...libraryPicks.map((pick) => ({ tag: `lib:${pick.code}`, verification: confirmedAs(`lib:${pick.code}`), age_at_onset: ages[`lib:${pick.code}`] ?? null })),
    ];
    if (otherSelected && otherText.trim().length > 0) {
      conditionItems.push({ tag: 'other', free_text: otherText.trim(), verification: confirmedAs('other'), age_at_onset: ages['other'] ?? null });
    }

    onChange({
      // Always sent. No condition picked means "None": an empty list, which also removes the conditions saved before.
      conditions: { items: conditionItems },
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
        purpose: (m.purpose ?? "").trim(),
      })),
      // Always sent once the step has loaded, so an empty list clears entries the user removed (for example "None").
      // The answers only count for relatives with no condition listed; a relative with conditions sends none.
      family_history: {
        items: familyItems,
        relation_answers: allRelations
          .filter((r) => listFor(r.key).length === 0 && relationAnswers[r.key])
          .map((r) => ({ ...relationFieldsOf(r.key, customRelations), status: relationAnswers[r.key] as string })),
      },
    });
  }, [draft, onChange]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasRealCondition = selectedConditions.some((c) => c !== 'None') || libraryPicks.length > 0;


  const [conditionQuery, setConditionQuery] = useState('');
  // The suggestion list is open only while the search box has focus. Blur closes it after a short delay, so a tap on a suggestion still lands.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<ElementRef<typeof TextInput>>(null);
  // The condition picked last: its row is highlighted and scrolled into view once the search closes.
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  const confirmSectionY = useRef(0);
  const revealKey = useRef<string | null>(null);
  // The condition to scroll to once a new pick lays out: the one added before it, so the page stops at a condition already in the list.
  const revealTarget = useRef<string | null>(null);
  // The highlight fades after one second, so the list does not stay marked.
  useEffect(() => {
    if (!highlightKey) return;
    const timer = setTimeout(() => setHighlightKey(null), 1000);
    return () => clearTimeout(timer);
  }, [highlightKey]);
  useEffect(() => {
    onSearchOpenChange?.(searchOpen);
    // Only the open state is reported; the callback is the screen's own setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchOpen]);
  // The search waits for typing to pause, then asks the server. The local words stand in while it loads or if it fails.
  const debouncedQuery = useDebouncedValue(conditionQuery, 300);
  // The list is the server's condition library: all entries when the box is empty, otherwise the entries whose name matches.
  const libraryList = useConditionLibrary(debouncedQuery);
  // Each condition picked from search is a chip. Other shows as its typed names, one chip each; removing one removes just that name.
  const otherItems = otherText.split(",").map((part) => part.trim()).filter((part) => part.length > 0);
  // One confirmation row per selected condition: each coded chip, each library pick, and the typed names together.
  const confirmItems: { key: string; label: string }[] = [
    ...selectedConditions
      .filter((label) => label !== OTHER_LABEL && label !== "None")
      .flatMap((label) => (CONDITION_TAG[label] ? [{ key: CONDITION_TAG[label], label }] : [])),
    ...libraryPicks.map((pick) => ({ key: `lib:${pick.code}`, label: pick.name })),
    ...(otherSelected && otherItems.length > 0 ? [{ key: "other", label: otherItems.join(", ") }] : []),
  ];
  // The last condition in the list before a new pick is added.
  const lastConfirmKey = (): string | null => confirmItems[confirmItems.length - 1]?.key ?? null;
  const libraryMatches: ConditionLibraryItem[] = libraryList.data ?? [];
  const libraryGroups = useConditionLibraryGroups();
  // With nothing typed, the list shows the body-area groups with a heading each. A search shows the matches in one list.
  type LibraryRow = { kind: 'header'; label: string } | { kind: 'entry'; entry: ConditionLibraryItem };
  const libraryRows: LibraryRow[] =
    debouncedQuery.trim() === '' && libraryGroups.data
      ? libraryGroups.data.flatMap((group) => [{ kind: 'header' as const, label: group.label }, ...group.items.map((entry) => ({ kind: 'entry' as const, entry }))])
      : libraryMatches.map((entry) => ({ kind: 'entry' as const, entry }));
  const librarySearching = debouncedQuery.trim() !== conditionQuery.trim() || libraryList.isFetching;

  // A picked entry is saved as an Other name. Picking it again removes it. The Other text is kept under its length limit.
  // Whether a name was typed under Other, so a search result for it shows as selected.
  const typedAsOther = (name: string) => otherItems.some((item) => item.toLowerCase() === name.toLowerCase());

  const pickLibraryEntry = (entry: ConditionLibraryItem) => {
    tapSelection();
    if (typedAsOther(entry.condition_name)) {
      // Already selected by its typed name under Other: taking it back removes that name.
      patchDraft({ otherText: otherItems.filter((item) => item.toLowerCase() !== entry.condition_name.toLowerCase()).join(", ") });
      return;
    }
    if (selectedConditions.includes(entry.condition_name)) {
      patchDraft({ conditions: selectedConditions.filter((c) => c !== entry.condition_name) });
      return;
    }
    if (libraryPicks.some((pick) => pick.code === entry.code || pick.name === entry.condition_name)) {
      patchDraft({ libraryPicks: libraryPicks.filter((pick) => pick.code !== entry.code && pick.name !== entry.condition_name) });
      return;
    }
    // Picking a library condition does not change the Other field: it is its own item.
    patchDraft({
      conditions: selectedConditions.filter((c) => c !== 'None'),
      libraryPicks: [...libraryPicks, { code: entry.code, name: entry.condition_name }],
    });
  };

  const toggleCondition = (item: string) => {
    tapSelection();
    let next: string[];
    if (item === 'None') {
      next = selectedConditions.includes('None') ? [] : ['None'];
    } else {
      const withoutNone = selectedConditions.filter((c) => c !== 'None');
      next = withoutNone.includes(item) ? withoutNone.filter((c) => c !== item) : [...withoutNone, item];
    }
    // Turning Other off also removes the typed conditions. Choosing None removes the library picks too.
    patchDraft({
      conditions: next,
      ...(next.includes(OTHER_LABEL) ? {} : { otherText: '' }),
      ...(item === 'None' ? { libraryPicks: [] } : {}),
    });
  };

  // Unselects one condition from its own row: a library pick, the Other text, or a coded condition.
  const removeConfirmItem = (key: string) => {
    if (key.startsWith('lib:')) {
      const code = key.slice(4);
      tapSelection();
      patchDraft({ libraryPicks: libraryPicks.filter((pick) => pick.code !== code) });
      return;
    }
    if (key === 'other') {
      toggleCondition(OTHER_LABEL);
      return;
    }
    const label = selectedConditions.find((c) => CONDITION_TAG[c] === key);
    if (label) toggleCondition(label);
  };

  // The family sheet: the search finds the conditions from the library list. Each selected condition shows its optional
  // answer (how sure, and the age it started) below the results. "No history" is set on the relative's card instead.
  const familyQuery = familySearch.trim().toLowerCase();
  const familyListVisible = familyListOpen || familyQuery.length >= 2;
  // One row per condition a relative has: a coded condition by its label, a library pick by its name.
  const relationRows = (relationKey: string, labels: string[]) =>
    labels.flatMap((label) => {
      if (isFamilyLibraryLabel(label)) {
        const key = `${relationKey}:${label}`;
        return [{ key, label: familyDetails[key]?.name ?? familyLibraryCode(label) }];
      }
      if (isFamilyTypedLabel(label)) {
        const key = `${relationKey}:${label}`;
        return [{ key, label: familyDetails[key]?.name ?? familyTypedText(label) }];
      }
      const tag = FAMILY_TAG_BY_LABEL[label];
      return tag ? [{ key: `${relationKey}:${tag}`, label: FAMILY_CONDITION_LABELS[tag] ?? tag }] : [];
    });
  // The library search in the family sheet: the same approved list as Conditions, used once the person types two letters.
  const debouncedFamilySearch = useDebouncedValue(familySearch, 300);
  const familyLibrary = useConditionLibrary(debouncedFamilySearch);
  // Adds a relative the person named. The name must be new, and at most 40 characters.
  const cancelAddRelation = () => {
    setAddingRelation(false);
    setRelationName('');
    setRelationError(null);
  };
  const addCustomRelation = () => {
    const name = relationName.trim().replace(/\s+/g, ' ');
    if (name.length === 0) {
      setRelationError('Type a name first');
      return;
    }
    if (allRelations.some((r) => r.label.toLowerCase() === name.toLowerCase())) {
      setRelationError('This relative is already listed');
      return;
    }
    tapSelection();
    const id = newId();
    patchDraft({
      custom_relations: [...customRelations, { id, name }],
      custom_family: { ...customFamily, [id]: [] },
    });
    cancelAddRelation();
  };
  // Removes a named relative with their conditions and answers.
  const removeRelation = (id: string) => {
    const key = `custom:${id}`;
    const nextFamily = { ...customFamily };
    delete nextFamily[id];
    const nextAnswers = { ...relationAnswers };
    delete nextAnswers[key];
    patchDraft({
      custom_relations: customRelations.filter((c) => c.id !== id),
      custom_family: nextFamily,
      relation_answers: nextAnswers,
      family_details: Object.fromEntries(Object.entries(familyDetails).filter(([k]) => !k.startsWith(`${key}:`))),
    });
  };

  // Closing the drawer also closes the list, so it opens closed the next time.
  const closeFamilyDrawer = () => {
    setActiveFamilyRelation(null);
    setFamilyListOpen(false);
  };
  const familyLibraryMatches: ConditionLibraryItem[] = familyListVisible ? (familyLibrary.data ?? []) : [];
  // Picking a library entry adds it to the relative as 'lib:<code>', with its name kept beside its answer. Picking it again removes it.
  // Adds the name the person typed for the relative, saved as their own condition ('other' with that text).
  const addFamilyTyped = (text: string) => {
    if (activeFamilyRelation === null || text.length === 0) return;
    tapSelection();
    const label = familyTypedLabel(text);
    const current = listFor(activeFamilyRelation);
    if (current.includes(label)) return;
    const next = [...current.filter((c) => c !== 'None'), label];
    const key = `${activeFamilyRelation}:${label}`;
    const patch = listPatch(activeFamilyRelation, next);
    patchDraft({
      ...patch,
      family_details: { ...familyDetails, [key]: { certainty: null, age: '', name: text } },
    });
    setFamilySearch('');
  };

  const pickFamilyLibrary = (entry: ConditionLibraryItem) => {
    if (activeFamilyRelation === null) return;
    tapSelection();
    const label = familyLibraryLabel(entry.code);
    const current = listFor(activeFamilyRelation);
    const next = current.includes(label) ? current.filter((c) => c !== label) : [...current.filter((c) => c !== 'None'), label];
    const key = `${activeFamilyRelation}:${label}`;
    const patch = listPatch(activeFamilyRelation, next);
    patchDraft({
      ...patch,
      family_details: { ...familyDetails, [key]: { certainty: familyDetails[key]?.certainty ?? null, age: familyDetails[key]?.age ?? '', name: entry.condition_name } },
    });
  };

  return (
    <View style={styles.container}>
      {/* 1. Conditions Section */}
      <View style={[styles.section, styles.conditionsSection, missing.includes('conditions') && styles.blockError]} onLayout={(e) => onFieldLayout?.('conditions', e.nativeEvent.layout.y)}>
        <View style={styles.sectionLabelRow}>
          <Text style={styles.sectionLabel}>Conditions</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="About the conditions list"
            hitSlop={8}
            onPress={() => setLibraryInfoOpen(true)}>
            <Ionicons name="information-circle-outline" size={20} color={colors.muted} />
          </Pressable>
        </View>
        {/* Search: pick a match from the list; picked conditions appear below the search and can be tapped to remove. A phrase with no match can be kept as Other, in the person's own words. */}
        <View style={styles.searchBox}>
          <TextInput
            ref={searchRef}
            value={conditionQuery}
            onChangeText={(text) => {
              setConditionQuery(text.slice(0, 60));
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            placeholder="Search a condition"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Search a condition"
            style={[styles.searchInput, { backgroundColor: colors.card, borderColor: colors.border }]}
          />
          {searchOpen ? (
            // In the page flow, sized to the screen, with its own scroll so the list loads more as it is scrolled.
            <View style={styles.inlineList} accessibilityRole="menu">
              <ScrollView
                style={{ flexGrow: 0, maxHeight: Math.max(240, windowHeight * 0.5) }}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                scrollEventThrottle={100}
                onScroll={({ nativeEvent }) => {
                  const { contentOffset, layoutMeasurement, contentSize } = nativeEvent;
                  const nearEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 96;
                  if (nearEnd && libraryList.hasNextPage && !libraryList.isFetchingNextPage) void libraryList.fetchNextPage();
                }}
                // A short first page cannot be scrolled, so the next page is asked for straight away.
                onContentSizeChange={(_, height) => {
                  if (height < Math.max(240, windowHeight * 0.5) && libraryList.hasNextPage && !libraryList.isFetchingNextPage) void libraryList.fetchNextPage();
                }}>
                {libraryRows.map((row) => {
                  if (row.kind === 'header') {
                    return (
                      <Text key={`group:${row.label}`} style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4, fontSize: 13, fontWeight: '800', color: colors.muted }}>
                        {row.label}
                      </Text>
                    );
                  }
                  const entry = row.entry;
                  // Picked here, or already selected as a condition with the same name, so the result shows it as selected.
                  const picked = libraryPicks.some((pick) => pick.code === entry.code || pick.name === entry.condition_name) || selectedConditions.includes(entry.condition_name) || typedAsOther(entry.condition_name);
                  return (
                    <Pressable
                      key={entry.code}
                      accessibilityRole="menuitem"
                      accessibilityState={{ selected: picked }}
                      onPress={() => {
                        pickLibraryEntry(entry);
                        setConditionQuery('');
                        // Close the list; a new pick is highlighted and scrolled to.
                        setSearchOpen(false);
                        searchRef.current?.blur();
                        if (!picked) {
                          setHighlightKey(`lib:${entry.code}`);
                          revealKey.current = `lib:${entry.code}`;
          revealTarget.current = lastConfirmKey();
                        }
                      }}
                      style={[styles.popoverRow, picked && styles.popoverRowPicked]}>
                      <Text style={[styles.popoverText, picked && styles.popoverTextPicked]}>{entry.condition_name}</Text>
                      {picked ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
                    </Pressable>
                  );
                })}
                {libraryList.isFetchingNextPage ? <ActivityIndicator style={styles.listLoading} color={colors.accent} /> : null}
              </ScrollView>
              {librarySearching && libraryMatches.length === 0 ? (
                <View style={styles.popoverRow}>
                  <Text style={styles.popoverText}>Searching…</Text>
                </View>
              ) : null}
              {libraryMatches.length === 0 && !librarySearching && conditionQuery.trim().length >= 2 ? (
                <Pressable
                  accessibilityRole="menuitem"
                  onPress={() => {
                    const phrase = conditionQuery.trim();
                    const joined = otherText.trim() ? `${otherText.trim()}, ${phrase}` : phrase;
                    if (!selectedConditions.includes(OTHER_LABEL)) toggleCondition(OTHER_LABEL);
                    patchDraft({ otherText: joined.slice(0, OTHER_TEXT_MAX) });
                    setConditionQuery('');
                    setSearchOpen(false);
                    searchRef.current?.blur();
                    setHighlightKey('other');
                    revealKey.current = 'other';
                    revealTarget.current = lastConfirmKey();
                  }}
                  style={styles.popoverRow}>
                  <Text style={styles.popoverText}>Add &quot;{conditionQuery.trim()}&quot; as Other</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      {hasRealCondition ? (
        <View style={[styles.section, styles.confirmSection]} onLayout={(e) => (confirmSectionY.current = e.nativeEvent.layout.y)}>
          {confirmItems.map((item) => {
            const current = verifications[item.key] ?? "self_reported";
            return (
              <FadeHighlight
                key={item.key}
                on={highlightKey === item.key}
                colors={colors}
                style={styles.confirmRow}
                onLayout={(e) => {
                  onFieldLayout?.(`pick:${item.key}`, confirmSectionY.current + e.nativeEvent.layout.y);
                  if (revealKey.current !== item.key) return;
                  revealKey.current = null;
                  const target = revealTarget.current ?? item.key;
                  revealTarget.current = null;
                  onRevealField?.(`pick:${target}`);
                }}>
                <View style={styles.confirmHead}>
                  <Text style={styles.confirmTitle}>{item.label}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.label}`}
                    hitSlop={8}
                    onPress={() => removeConfirmItem(item.key)}
                    style={styles.confirmRemove}>
                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                  </Pressable>
                </View>
                <View style={styles.chipsWrap}>
                  {VERIFICATION_OPTIONS.map((option) => (
                    <FadeChip
                      key={option.value}
                      label={option.label}
                      selected={current === option.value}
                      colors={colors}
                      chipStyle={styles.chip}
                      textStyle={styles.chipText}
                      onPress={() => {
                        tapSelection();
                        patchDraft({ verifications: { ...verifications, [item.key]: option.value } });
                      }}
                    />
                  ))}
                </View>
                <TextInput
                  value={ages[item.key] == null ? '' : String(ages[item.key])}
                  onChangeText={(text) => {
                    const digits = text.replace(/[^0-9]/g, '').slice(0, 3);
                    patchDraft({ ages: { ...ages, [item.key]: digits === '' ? null : Math.min(Number(digits), 120) } });
                  }}
                  keyboardType="number-pad"
                  placeholder="Age when it started (optional)"
                  placeholderTextColor={colors.placeholder}
                  accessibilityLabel={`Age when ${item.label} started`}
                  style={styles.ageInput}
                />
              </FadeHighlight>
            );
          })}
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

      <BottomSheet visible={libraryInfoOpen} onClose={() => setLibraryInfoOpen(false)}>
        <ScrollView
          style={{ maxHeight: windowHeight * 0.7 }}
          contentContainerStyle={styles.libraryInfoContent}
          showsVerticalScrollIndicator
          nestedScrollEnabled
          onScroll={({ nativeEvent }) => {
            const { contentOffset, layoutMeasurement, contentSize } = nativeEvent;
            const nearEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 48;
            if (nearEnd && libraryAll.hasNextPage && !libraryAll.isFetchingNextPage) void libraryAll.fetchNextPage();
          }}
          // A first page shorter than the sheet cannot be scrolled, so the next page is asked for straight away.
          onContentSizeChange={(_, height) => {
            if (height < windowHeight * 0.7 && libraryAll.hasNextPage && !libraryAll.isFetchingNextPage) void libraryAll.fetchNextPage();
          }}
          scrollEventThrottle={100}>
          {libraryAll.isError ? <Text style={[styles.libraryInfoText, { color: colors.muted }]}>The list could not be loaded. Try again later.</Text> : null}
          {libraryAll.data === undefined && !libraryAll.isError ? <Text style={[styles.libraryInfoText, { color: colors.muted }]}>Loading…</Text> : null}
          {libraryAll.data?.map((entry) => (
            <View key={entry.code} style={styles.libraryInfoRow}>
              <Text style={[styles.libraryInfoName, { color: colors.text }]}>{entry.condition_name}</Text>
              <Text style={[styles.libraryInfoText, { color: colors.muted }]}>
                {entry.description ?? 'No summary yet.'}
              </Text>
              {entry.description_source ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Read more about ${entry.condition_name} on the source page`}
                  onPress={() => void Linking.openURL(entry.description_source as string)}>
                  <Text style={[styles.libraryInfoSource, { color: colors.accent }]}>Read more on the source page</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {libraryAll.isFetchingNextPage ? <ActivityIndicator style={styles.listLoading} color={colors.accent} /> : null}
        </ScrollView>
      </BottomSheet>

      {/* 4. Family Section: one card per relative, with its conditions, its answer and the details of each condition */}
      <View style={styles.section} onLayout={(e) => onFieldLayout?.('family', e.nativeEvent.layout.y)}>
        <Text style={styles.sectionLabel}>Family medical history</Text>
        <Text style={styles.sectionHelp}>
          Health conditions that run in your close family, such as diabetes, heart disease or high blood pressure. Tap a row and choose what they had, if anything.
        </Text>
        <View style={styles.familyStack}>
          {allRelations.map((r) => {
            const conditions = relationRows(r.key, listFor(r.key));
            return (
              <FamilyRelationCard
                key={r.key}
                relation={r.label}
                onRemove={r.key.startsWith('custom:') ? () => removeRelation(r.key.slice(7)) : undefined}
                conditions={conditions}
                details={familyDetails}
                answer={relationAnswers[r.key] ?? null}
                onOpen={() => {
                  setFamilySearch('');
                  setActiveFamilyRelation(r.key);
                }}
                onAnswer={(status) => patchDraft({ relation_answers: { ...relationAnswers, [r.key]: status } })}
                onDetail={(key, patch) =>
                  patchDraft({
                    family_details: { ...familyDetails, [key]: { certainty: familyDetails[key]?.certainty ?? null, age: familyDetails[key]?.age ?? '', ...patch } },
                  })
                }
              />
            );
          })}
        </View>
        {customRelations.length < MAX_CUSTOM_RELATIONS ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add another relative" onPress={() => setAddingRelation(true)} style={styles.addRelationButton}>
            <Ionicons name="add" size={18} color={colors.accent} />
            <Text style={styles.addRelationText}>Other relation</Text>
          </Pressable>
        ) : null}
      </View>

      {/* The name is typed in a panel at the bottom of the screen, lifted above the keyboard, so the text being typed is always seen. */}
      <Modal visible={addingRelation && customRelations.length < MAX_CUSTOM_RELATIONS} transparent animationType="fade" onRequestClose={cancelAddRelation}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.composerBackdrop}>
          <Pressable accessibilityLabel="Close" onPress={cancelAddRelation} style={StyleSheet.absoluteFill} />
          <View style={styles.composer}>
            <Text style={styles.composerTitle}>Other relation</Text>
            <TextInput
              value={relationName}
              onChangeText={(text) => {
                setRelationName(text.slice(0, 40));
                setRelationError(null);
              }}
              placeholder="Who is it? For example Uncle"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Name of the relative"
              style={[styles.searchInput, { backgroundColor: colors.card, borderColor: colors.border }]}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={addCustomRelation}
            />
            {relationError ? <Text style={styles.relationError}>{relationError}</Text> : null}
            <View style={styles.addRelationActions}>
              <Pressable accessibilityRole="button" onPress={cancelAddRelation} style={styles.popoverRow}>
                <Text style={styles.popoverText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={addCustomRelation} style={styles.popoverRow}>
                <Text style={[styles.popoverText, { color: colors.accent }]}>Add</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <BottomSheet visible={activeFamilyRelation !== null} onClose={() => closeFamilyDrawer()} swipeToClose={false}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {activeFamilyRelation === 'father'
                ? "Father's Health"
                : activeFamilyRelation === 'mother'
                ? "Mother's Health"
                : activeFamilyRelation === 'wife'
                ? "Wife's Health"
                : activeFamilyRelation === 'sibling'
                ? 'Sibling(s) Health'
                : `${allRelations.find((r) => r.key === activeFamilyRelation)?.label ?? 'Other relative'}'s Health`}
            </Text>
            <Pressable onPress={() => closeFamilyDrawer()} hitSlop={8} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <TextInput
            value={familySearch}
            onChangeText={setFamilySearch}
            onFocus={() => setFamilyListOpen(true)}
            placeholder="Search a condition"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Search family conditions"
            style={[styles.searchInput, { backgroundColor: colors.card, borderColor: colors.border }]}
          />

          <ScrollView
            style={{ flexGrow: 0, maxHeight: windowHeight * 0.52 }}
            contentContainerStyle={styles.sheetBody}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator>
            {familyListVisible ? (
              <View style={styles.resultsBox}>
                <ScrollView
                  style={{ flexGrow: 0, maxHeight: 220, overscrollBehavior: 'contain', touchAction: 'pan-y' } as ViewStyle}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  scrollEventThrottle={100}
                  onScroll={({ nativeEvent }) => {
                    const { contentOffset, layoutMeasurement, contentSize } = nativeEvent;
                    const nearEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 48;
                    if (nearEnd && familyLibrary.hasNextPage && !familyLibrary.isFetchingNextPage) void familyLibrary.fetchNextPage();
                  }}
                  onContentSizeChange={(_, height) => {
                    if (height < 220 && familyLibrary.hasNextPage && !familyLibrary.isFetchingNextPage) void familyLibrary.fetchNextPage();
                  }}>
                  {familyLibraryMatches.map((entry) => {
                    const picked = activeFamilyRelation !== null && listFor(activeFamilyRelation).includes(familyLibraryLabel(entry.code));
                    return (
                      <Pressable
                        key={entry.code}
                        accessibilityRole="menuitem"
                        accessibilityState={{ selected: picked }}
                        onPress={() => pickFamilyLibrary(entry)}
                        style={[styles.popoverRow, picked && styles.popoverRowPicked]}>
                        <Text style={[styles.popoverText, picked && styles.popoverTextPicked]}>{entry.condition_name}</Text>
                        {picked ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
                      </Pressable>
                    );
                  })}
                  {familyLibraryMatches.length === 0 && !familyLibrary.isFetching && familyQuery.length > 0 ? (
                    <Pressable
                      accessibilityRole="menuitem"
                      onPress={() => addFamilyTyped(familySearch.trim().slice(0, 200))}
                      style={styles.popoverRow}>
                      <Text style={styles.popoverText}>Add &quot;{familySearch.trim()}&quot; as Other</Text>
                    </Pressable>
                  ) : null}
                  {familyLibrary.isFetchingNextPage ? <ActivityIndicator style={styles.listLoading} color={colors.accent} /> : null}
                </ScrollView>
              </View>
            ) : null}

          </ScrollView>

          <Pressable onPress={() => closeFamilyDrawer()} style={styles.modalDoneBtn}>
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
  selectedList: { marginTop: 8 },
  selectedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  selectedName: { fontFamily: 'Poppins_500Medium', fontSize: 14, color: colors.text },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // The Conditions section is above the sections below it, so the search results float over them.
  conditionsSection: { position: 'relative', zIndex: 30, elevation: 30 },
  searchBox: { gap: 8, zIndex: 20 },
  familyStack: { gap: 12 },
  // The list sits in the flow under the search box, so the content below it moves down instead of being painted over.
  addRelationButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  addRelationText: { fontFamily: 'Poppins_500Medium', fontSize: 14, color: colors.accent },
  addRelation: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  composerBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  composer: { gap: 12, padding: 16, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  composerTitle: { fontFamily: 'Poppins_600SemiBold', fontSize: 15, color: colors.text },
  addRelationActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  relationError: { fontFamily: 'Poppins_400Regular', fontSize: 12, color: colors.error },
  inlineList: { marginTop: 6, padding: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, gap: 2 },
  sectionLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  libraryInfoContent: { gap: 14, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  libraryInfoTitle: { fontFamily: 'Poppins_600SemiBold', fontSize: 17 },
  libraryInfoText: { fontFamily: 'Poppins_400Regular', fontSize: 14, lineHeight: 21 },
  libraryInfoRow: { gap: 4, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  libraryInfoName: { fontFamily: 'Poppins_500Medium', fontSize: 15 },
  libraryInfoSource: { fontFamily: 'Poppins_500Medium', fontSize: 13, paddingVertical: 6 },
  // overscrollBehavior keeps a scroll inside the list on web and mobile browsers, so the page does not move with it.
  popoverRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 52, paddingHorizontal: 14, borderRadius: 10 },
  popoverText: { flexShrink: 1, fontFamily: 'Poppins_400Regular', fontSize: 15, lineHeight: 21, color: colors.text },
  // A picked entry fills its whole row, not just a tick at the end.
  popoverRowPicked: { backgroundColor: colors.accentSoft },
  popoverTextPicked: { fontFamily: 'Poppins_500Medium', color: colors.onSoft },
  searchInput: { height: 40, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 12, fontFamily: 'Poppins_400Regular', fontSize: 14, color: colors.text },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#B9AE97',
    backgroundColor: colors.card,
  },
  chipCheck: {
    marginRight: 4,
    alignSelf: 'center',
  },
  chipClose: {
    marginLeft: 6,
    alignSelf: 'center',
  },
  chipText: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 13,
    color: colors.muted,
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
    borderRadius: 12,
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
  sheetBody: {
    gap: 16,
    paddingBottom: 4,
  },
  resultsBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  listLoading: {
    paddingVertical: 12,
  },
  // Pulls the confirmation list up under the search (the container gap is 28px; this leaves about 12px).
  confirmSection: { marginTop: -16 },
  // One block per selected condition: a divider, its name, then its answers, so each answer reads as belonging to the name above it.
  // The horizontal padding is set with a matching negative margin, so the content stays where it was and the highlight has room around it.
  confirmRow: {
    gap: 10,
    paddingTop: 14,
    paddingBottom: 6,
    paddingHorizontal: 12,
    marginHorizontal: -12,
    borderRadius: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  ageInput: { height: 42, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF', paddingHorizontal: 12, fontFamily: 'Poppins_400Regular', fontSize: 14, color: colors.text },
  confirmHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  confirmTitle: { flex: 1, fontFamily: 'Poppins_600SemiBold', fontSize: 15, color: colors.text },
  confirmRemove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  confirmName: {
    fontFamily: 'Poppins_600SemiBold',
    fontSize: 15,
    color: colors.text,
  },
  drawerLabel: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 13,
    color: colors.onSoft,
  },
  sectionHint: {
    fontFamily: 'Poppins_400Regular',
    fontSize: 13,
    color: colors.muted,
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
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#B9AE97',
    backgroundColor: colors.card,
  },
  modalChipSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  modalDoneBtn: {
    height: 48,
    borderRadius: 16,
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
