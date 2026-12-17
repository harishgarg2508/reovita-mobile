import { PremiumGate } from '@features/subscription';
import { QuestsScreen } from '@features/social';

export default function QuestsRoute() {
  return (
    <PremiumGate feature="social">
      <QuestsScreen />
    </PremiumGate>
  );
}
