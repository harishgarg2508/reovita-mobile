// Shapes of the health profile API. Values are numbers and short text only; nothing here is logged.
export interface ProfileBiomarker {
  code: string;
  name: string;
  value: number;
  unit: string;
  status: string;
  collected_on: string;
  report_id: string;
}

export interface GuidanceArea {
  focus: string;
  notes: string[];
}

// What the AI advises from the reports so far. The values themselves are on the reports.
export interface ProfileGuidance {
  nutrition: GuidanceArea;
  exercise: GuidanceArea;
  calories: GuidanceArea;
  recipes: { favour: string[]; limit: string[] };
  based_on_report_id: string;
  updated_at: string;
}

// The parts of the plan a person can update on their own.
export type RefreshArea = 'nutrition' | 'exercise' | 'calories' | 'foods';

export interface ProfileView {
  updated_at: string | null;
  guidance: ProfileGuidance | null;
  latest_summary?: ReportSummary | null;
}

export interface ProfileChange {
  code: string;
  name: string;
  kind: 'new' | 'value' | 'status';
  before: { value: number; status: string } | null;
  after: { value: number; status: string };
}

export interface ProfileUpdate {
  id: string;
  report_id: string;
  created_at: string;
  changes: ProfileChange[];
}

export interface ReportSummary {
  report_id: string;
  collected_on: string;
  headline: string;
  notes: string[];
  created_at: string;
}
