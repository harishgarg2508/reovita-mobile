import { PremiumGate } from '@features/subscription';
import { ScanHistoryScreen } from '@features/food-scan';

export default function FridgeHistoryRoute() {
  return (
    <PremiumGate feature="fridge_scan">
      <ScanHistoryScreen kind="fridge" />
    </PremiumGate>
  );
}
