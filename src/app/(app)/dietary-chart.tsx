import { useLocalSearchParams } from 'expo-router';

import { PremiumGate } from '@features/subscription';
import { DietaryChartScreen } from '@features/dietary-chart';

// The diet chart is a Plus feature: an account without it sees the plan list. A day from the history can be passed as ?day=YYYY-MM-DD.
export default function DietaryChartRoute() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  return (
    <PremiumGate feature="dietary_guidance">
      <DietaryChartScreen initialDay={typeof day === 'string' ? day : undefined} />
    </PremiumGate>
  );
}
