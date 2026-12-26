import { useLocalSearchParams } from 'expo-router';

import { DietWaterTabs } from '@widgets/diet-water-tabs';

// The diet plan and water intake share one screen with tabs.
// ?water-intake=true opens the water tab, ?diet-plan=true opens the diet plan tab. ?day=YYYY-MM-DD picks a day from the history.
export default function DietaryChartRoute() {
  const params = useLocalSearchParams<{ day?: string; 'water-intake'?: string }>();
  const initialTab = params['water-intake'] === 'true' ? 'water' : 'diet';
  // Keyed by the tab in the address, so a change to the query switches the tab on screen.
  return <DietWaterTabs key={initialTab} initialTab={initialTab} initialDay={typeof params.day === 'string' ? params.day : undefined} />;
}
