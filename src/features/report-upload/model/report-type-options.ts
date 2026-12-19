import type { Ionicons } from '@expo/vector-icons';

import type { ReportType } from '@entities/report';

export interface ReportTypeOption {
  value: ReportType;
  label: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
}

// What the person can say they are uploading. Only lab reports are offered in the app for now; the other kinds
// (prescription, scan, other) are kept out of the UI until they are opened up again.
export const REPORT_TYPE_OPTIONS: ReportTypeOption[] = [
  { value: 'blood_report', label: 'Lab report', hint: 'Lab results. Read, explained and added to your score.', icon: 'water-outline' },
];
