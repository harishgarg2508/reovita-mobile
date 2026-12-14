import { PremiumGate } from '@features/subscription';
import { CalorieTrackerScreen } from '@features/calorie-tracker';

export default function CalorieTrackerRoute() {
  return (
    <PremiumGate feature="Calorie tracker">
      <CalorieTrackerScreen />
    </PremiumGate>
  );
}
