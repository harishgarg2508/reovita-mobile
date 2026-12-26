import { useLocalSearchParams } from 'expo-router';

import { FitMePlanDetailScreen } from '@features/fit-me';

export default function FitMePlanRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FitMePlanDetailScreen id={id ?? ''} />;
}
