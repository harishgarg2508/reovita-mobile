import { PremiumGate } from '@features/subscription';
import { CalorieTrackerScreen } from '@features/calorie-tracker';

export default function CalorieTrackerRoute() {
  return (
    <PremiumGate feature="meal_scan">
      <CalorieTrackerScreen />
    </PremiumGate>
  );
}
