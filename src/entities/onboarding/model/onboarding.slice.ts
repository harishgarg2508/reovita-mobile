import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

// Form values for each onboarding step, kept in Redux so they survive moving between steps and restarts.
export type OnboardingSex = 'female' | 'male' | 'other' | 'prefer_not_to_say';

export interface BasicsDraft {
  year: number | null;
  sex: OnboardingSex | null;
  height: string;
  weight: string;
}

// One medicine on the list. dose and schedule_times are optional; ingredient_ids come from the knowledge base when a name is matched.
// An empty ingredient_ids means "not matched": the medicine is kept, but it is not checked for interactions.
// The id is made on the device and is what the server updates by, so a rename does not create a second row.
// The medicine list is never written to device storage (see the transform in app-root/store).
export interface MedicationDraft {
  id: string;
  name: string;
  dose: string;
  schedule_times: string[];
  ingredient_ids: string[];
  // What the person reports about their use. Not a prescription.
  use_status: 'current' | 'past' | 'unsure';
  purpose: string;
}

export type FamilyCertainty = 'self_reported' | 'clinician_confirmed' | 'suspected' | 'historical' | 'known' | 'unsure';
// For a relative with no condition to list. The person's own answer.
export type RelationAnswerStatus = 'no_known_history' | 'unknown' | 'prefer_not_to_say';

// How sure the person is about one family condition, and its start age as typed (empty when not known).
export interface FamilyDetailDraft {
  certainty: FamilyCertainty | null;
  age: string;
  // Only for a condition picked from the library: its name, shown on the card.
  name?: string;
}

// Who confirmed a condition. The person's own answer.
export type ConditionVerification = 'self_reported' | 'clinician_confirmed' | 'suspected' | 'historical';

// An approved library condition the person picked. It is saved as its own item, named by its code.
export interface LibraryPick {
  code: string;
  name: string;
}

export interface HistoryDraft {
  conditions: string[];
  otherText: string;
  libraryPicks: LibraryPick[];
  // Who confirmed each condition, keyed by its item key: a coded tag (diabetes), 'other' or 'lib:<code>'. A key with no value is self-reported.
  verifications: Partial<Record<string, ConditionVerification>>;
  // Age when each condition started, keyed like verifications. A key with no value is not given.
  ages?: Partial<Record<string, number | null>>;
  medications: MedicationDraft[];
  // "I don't take any medicines": the person said the list is empty on purpose. Kept in memory with the list, never written to the device.
  noMedications: boolean;
  father: string[];
  mother: string[];
  sibling: string[];
  wife: string[];
  // Relatives the person named (relation other). Each has an id; its conditions are in custom_family under that id.
  custom_relations: { id: string; name: string }[];
  custom_family: Record<string, string[]>;
  // Keyed by `${relation}:${server tag}`, e.g. father:diabetes.
  family_details: Record<string, FamilyDetailDraft>;
  // Keyed by relation (father, mother, sibling, wife).
  relation_answers: Record<string, RelationAnswerStatus | null>;
}

export interface LifestyleDraft {
  sleep: number | null;
  stress: number | null;
  diet: string | null;
  smoking: string | null;
  alcohol: string | null;
  exercise: string | null;
  occupation: string | null;
  activity_level: string | null;
}

export interface OnboardingState {
  basics: BasicsDraft;
  history: HistoryDraft;
  lifestyle: LifestyleDraft;
}

export const DEFAULT_BIRTH_YEAR = 1995;

const initialState: OnboardingState = {
  basics: { year: null, sex: null, height: '', weight: '' },
  // Step 2 starts empty. The user picks each item.
  history: {
    conditions: [],
    otherText: '',
    libraryPicks: [],
    verifications: {},
    medications: [],
    noMedications: false,
    father: [],
    mother: [],
    sibling: [],
    wife: [],
    custom_relations: [],
    custom_family: {},
    family_details: {},
    relation_answers: {},
  },
  lifestyle: { sleep: null, stress: null, diet: null, smoking: null, alcohol: null, exercise: null, occupation: null, activity_level: null },
};

export const onboardingSlice = createSlice({
  name: 'onboarding',
  initialState,
  reducers: {
    basicsDraftSet(state, action: PayloadAction<Partial<BasicsDraft>>) {
      state.basics = { ...state.basics, ...action.payload };
    },
    historyDraftSet(state, action: PayloadAction<Partial<HistoryDraft>>) {
      state.history = { ...state.history, ...action.payload };
    },
    lifestyleDraftSet(state, action: PayloadAction<Partial<LifestyleDraft>>) {
      state.lifestyle = { ...state.lifestyle, ...action.payload };
    },
    onboardingDraftsReset() {
      return initialState;
    },
  },
});

export const { basicsDraftSet, historyDraftSet, lifestyleDraftSet, onboardingDraftsReset } = onboardingSlice.actions;
export const onboardingReducer = onboardingSlice.reducer;
