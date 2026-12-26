import { PremiumGate } from '@features/subscription';
import { useLocalSearchParams } from 'expo-router';

import { JourneyScreen } from '@features/social';

export default function JourneyRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <PremiumGate feature="social">
      <JourneyScreen id={String(id ?? '')} />
    </PremiumGate>
  );
}
