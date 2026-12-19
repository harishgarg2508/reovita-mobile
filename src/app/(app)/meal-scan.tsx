import { PremiumGate } from '@features/subscription';
import { ScanScreen } from '@features/food-scan';

export default function MealScanRoute() {
  return (
    <PremiumGate feature="meal_scan">
      <ScanScreen kind="meal" />
    </PremiumGate>
  );
}
