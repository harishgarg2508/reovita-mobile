import { PremiumGate } from '@features/subscription';
import { FitMeHubScreen } from '@features/fit-me';

export default function FitMeHubRoute() {
  return (
    <PremiumGate feature="fit_me">
      <FitMeHubScreen />
    </PremiumGate>
  );
}
