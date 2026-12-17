import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useSubscription } from '@entities/subscription';
import { usePalette } from '@shared/ui/theme';

import { PlanListScreen } from './plan-list-screen';

// Wraps a screen that needs one feature of a plan (the feature key from the server, e.g. 'meal_scan'). An account whose plan has it sees the screen; any
// other account sees the plan list instead, with a line saying which plan includes the feature. While the plan loads a spinner shows. If the plan cannot be
// read the screen is shown anyway: the server checks the feature on every route, so nothing is opened by this.
export function PremiumGate({ feature, children }: { feature: string; children: ReactNode }) {
  const p = usePalette();
  const plan = useSubscription();
  if (plan.isPending) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: p.bg }}>
        <ActivityIndicator color={p.accent} />
      </View>
    );
  }
  if (plan.isSuccess && !plan.hasFeature(feature)) return <PlanListScreen feature={feature} />;
  return <>{children}</>;
}
