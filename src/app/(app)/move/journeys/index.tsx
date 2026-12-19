import { PremiumGate } from '@features/subscription';
import { JourneysScreen } from '@features/social';

export default function JourneysRoute() {
  return (
    <PremiumGate feature="social">
      <JourneysScreen />
    </PremiumGate>
  );
}
