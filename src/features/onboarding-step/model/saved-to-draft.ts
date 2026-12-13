import { newId } from '@shared/lib';
import type { BasicsDraft, FamilyCertainty, HistoryDraft, LifestyleDraft, MedicationDraft, OnboardingSex, RelationAnswerStatus } from '@entities/onboarding';
import { FAMILY_CONDITION_LABELS, familyLibraryLabel, familyTypedLabel } from './family-conditions';
import { OTHER_LABEL } from './other-conditions';

// Turns the values the server saved for a step (GET /v1/onboarding/steps/{step}) into the shape the step
// forms keep in their drafts. Null or missing values are left out, so the form shows them as not filled yet.

// Server condition tags back to the labels the conditions form shows.
const TAG_LABEL: Record<string, string> = {
  diabetes: 'Diabetes',
  hypertension: 'Hypertension',
  thyroid: 'Thyroid',
  cvd: 'Heart Disease',
  ckd: 'Kidney Disease',
};

type Saved = Record<string, unknown>;

interface SavedMedication {
  id?: string;
  name: string | null;
  dose: string | null;
  schedule_times?: string[];
  ingredient_ids?: string[];
  use_status?: string;
  purpose?: string | null;
}

const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const str = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 ? value : null);

export function basicsFromSaved(saved: Saved): Partial<BasicsDraft> {
  const patch: Partial<BasicsDraft> = {};
  const year = num(saved.birth_year);
  if (year !== null) patch.year = year;
  const sex = str(saved.sex);
  if (sex) patch.sex = sex as OnboardingSex;
  const height = num(saved.height_cm);
  if (height !== null) patch.height = String(height);
  const weight = num(saved.weight_kg);
  if (weight !== null) patch.weight = String(weight);
  return patch;
}

export function historyFromSaved(saved: Saved): Partial<HistoryDraft> {
  const conditions = (saved.conditions as { tag: string; free_text: string | null; verification?: string; age_at_onset?: number | null; library_name?: string | null }[] | undefined) ?? [];
  const family =
    (saved.family_history as
      | {
          relation: string;
          relation_label?: string | null;
          condition: string;
          library_code?: string | null;
          library_name?: string | null;
          free_text?: string | null;
          certainty?: string | null;
          age_at_onset?: number | null;
        }[]
      | undefined) ?? [];
  const medications = (saved.medications as SavedMedication[] | undefined) ?? [];

  // Every tag becomes its chip label. The free text of 'other' holds the typed conditions; when there are any,
  // the Other chip is selected too, so its field and chips are shown.
  const conditionLabels = conditions
    .filter((c) => c.tag !== 'other' && !c.tag.startsWith('lib:'))
    .map((c) => TAG_LABEL[c.tag] ?? null)
    .filter((label): label is string => label !== null);
  const other = (conditions.find((c) => c.tag === 'other')?.free_text ?? '').trim();
  if (other) conditionLabels.push(OTHER_LABEL);
  // The block was saved with no conditions: the user answered "None".
  // A library condition comes back as lib:<code>, with its name, and is restored as its own pick.
  const libraryPicks = conditions
    .filter((c) => c.tag.startsWith('lib:'))
    .map((c) => ({ code: c.tag.slice(4), name: c.library_name ?? c.tag.slice(4) }));
  if (conditionLabels.length === 0 && libraryPicks.length === 0 && saved.conditions_answered === true) conditionLabels.push('None');
  // Each item keeps the confirmation it was saved with, so every condition restores its own.
  const verifications = Object.fromEntries(
    conditions.map((c) => [c.tag, (c.verification ?? 'self_reported') as HistoryDraft['verifications'][string]]),
  );

  // The server stores family conditions as tags (diabetes); the picker shows their labels (Diabetes).
  // A library pick comes back with its code and name, and is kept under 'lib:<code>' like the picks made on this device.
  // A typed name comes back as 'typed:<text>', kept the same way.
  const familyKey = (f: { condition: string; library_code?: string | null; free_text?: string | null }) =>
    f.library_code ? familyLibraryLabel(f.library_code) : f.free_text ? familyTypedLabel(f.free_text) : f.condition;
  // A relative the person named (relation other) becomes one custom relation, keyed custom:<id> the way the form shows it.
  const savedAnswers = (saved.relation_answers as { relation: string; relation_label?: string | null; status: string }[] | undefined) ?? [];
  const labelOf = (row: { relation: string; relation_label?: string | null }) => (row.relation === 'other' ? (row.relation_label ?? '').trim() : row.relation);
  const names = [...new Set([...family, ...savedAnswers].filter((row) => row.relation === 'other').map((row) => (row.relation_label ?? '').trim()).filter(Boolean))].slice(0, 3);
  const customRelations = names.map((name) => ({ id: newId(), name }));
  const keyOf = (row: { relation: string; relation_label?: string | null }) => {
    if (row.relation !== 'other') return row.relation;
    const found = customRelations.find((c) => c.name === labelOf(row));
    return found ? `custom:${found.id}` : 'other';
  };
  const byKey = (key: string) =>
    family
      .filter((f) => keyOf(f) === key)
      .map((f) => (f.library_code ? familyLibraryLabel(f.library_code) : f.free_text ? familyTypedLabel(f.free_text) : FAMILY_CONDITION_LABELS[f.condition]))
      .filter((label): label is string => Boolean(label));

  return {
    conditions: conditionLabels,
    otherText: other,
    libraryPicks,
    verifications,
    ages: Object.fromEntries(conditions.map((c) => [c.tag, c.age_at_onset ?? null])),
    // Rows come back with the id and ingredients the server holds, so a save updates them instead of adding copies.
    // A row from an older response without an id gets a new one, and is saved as a new medicine.
    medications: medications
      .filter((m): m is SavedMedication & { name: string } => !!m.name)
      .map((m) => ({
        id: m.id ?? newId(),
        name: m.name,
        dose: m.dose ?? '',
        schedule_times: m.schedule_times ?? [],
        ingredient_ids: m.ingredient_ids ?? [],
        use_status: (m.use_status as MedicationDraft['use_status'] | undefined) ?? 'current',
        purpose: m.purpose ?? '',
      })),
    father: byKey('father'),
    mother: byKey('mother'),
    sibling: byKey('sibling'),
    wife: byKey('wife'),
    custom_relations: customRelations,
    custom_family: Object.fromEntries(customRelations.map((c) => [c.id, byKey(`custom:${c.id}`)])),
    relation_answers: Object.fromEntries(savedAnswers.map((a) => [keyOf(a), a.status as RelationAnswerStatus])),
    family_details: Object.fromEntries(
      family.map((f) => [
        `${keyOf(f)}:${familyKey(f)}`,
        {
          certainty: (f.certainty as FamilyCertainty | null | undefined) ?? null,
          age: f.age_at_onset === null || f.age_at_onset === undefined ? '' : String(f.age_at_onset),
          ...(f.library_code ? { name: f.library_name ?? f.library_code } : f.free_text ? { name: f.free_text } : {}),
        },
      ]),
    ),
  };
}

export function lifestyleFromSaved(saved: Saved): Partial<LifestyleDraft> {
  const patch: Partial<LifestyleDraft> = {};
  const sleep = num(saved.sleep);
  if (sleep !== null) patch.sleep = sleep;
  const stress = num(saved.stress);
  if (stress !== null) patch.stress = stress;
  for (const key of ['diet', 'smoking', 'alcohol', 'exercise', 'occupation', 'activity_level'] as const) {
    const value = str(saved[key]);
    if (value) patch[key] = value;
  }
  return patch;
}
