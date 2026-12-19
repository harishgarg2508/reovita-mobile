import type { Href } from 'expo-router';

import { ScanHistoryScreen } from '@features/food-scan';

// The meal scans, opened from the calorie tracker. Back returns to the tracker.
export default function CalorieMealHistoryRoute() {
  return <ScanHistoryScreen kind="meal" backTo={'/(app)/calorie-tracker' as Href} />;
}
