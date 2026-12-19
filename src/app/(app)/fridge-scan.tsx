import { PremiumGate } from '@features/subscription';
import { ScanScreen } from '@features/food-scan';

export default function FridgeScanRoute() {
  return (
    <PremiumGate feature="fridge_scan">
      <ScanScreen kind="fridge" />
    </PremiumGate>
  );
}
