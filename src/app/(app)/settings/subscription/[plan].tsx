import { useLocalSearchParams } from 'expo-router';

import { PlanDetailScreen } from '@features/subscription';
import { PLAN_ORDER, type Plan } from '@entities/subscription';

export default function PlanRoute() {
  const { plan } = useLocalSearchParams<{ plan: string }>();
  const key = (PLAN_ORDER as string[]).includes(String(plan)) ? (String(plan) as Plan) : 'free';
  return <PlanDetailScreen plan={key} />;
}
