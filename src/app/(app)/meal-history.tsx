import { PremiumGate } from '@features/subscription';
import { ScanHistoryScreen } from '@features/food-scan';

export default function MealHistoryRoute() {
  return (
    <PremiumGate feature="meal_scan">
      <ScanHistoryScreen kind="meal" />
    </PremiumGate>
  );
}
