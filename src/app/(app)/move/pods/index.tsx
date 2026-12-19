import { PremiumGate } from '@features/subscription';
import { PodsScreen } from '@features/social';

export default function PodsRoute() {
  return (
    <PremiumGate feature="social">
      <PodsScreen />
    </PremiumGate>
  );
}
