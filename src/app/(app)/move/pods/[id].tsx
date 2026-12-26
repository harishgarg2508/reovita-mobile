import { PremiumGate } from '@features/subscription';
import { useLocalSearchParams } from 'expo-router';

import { PodScreen } from '@features/social';

export default function PodRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <PremiumGate feature="social">
      <PodScreen id={String(id ?? '')} />
    </PremiumGate>
  );
}
