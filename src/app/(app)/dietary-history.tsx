import { PremiumGate } from '@features/subscription';
import { DietaryHistoryScreen } from '@features/dietary-chart';

// The full history of diet charts: a Plus feature, like the chart itself.
export default function DietaryHistoryRoute() {
  return (
    <PremiumGate feature="dietary_guidance">
      <DietaryHistoryScreen />
    </PremiumGate>
  );
}
