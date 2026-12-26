import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchPlanHistory, fetchPlans, fetchSubscription, fetchUsage, fetchUsageEvents, testActivate, testCancel, verifyGooglePurchase } from './subscription.api';
import type { Plan, Subscription } from './subscription.types';

// The plan of this account. A screen that needs a feature asks hasFeature before it shows. locked is true only once the server has answered, and the
// account is on the free plan, so nothing flashes as locked while the plan loads. The server checks every feature on its routes too: this only decides what to show.
export function useSubscription() {
  const query = useQuery({ queryKey: queryKeys.subscription.detail(), queryFn: fetchSubscription, staleTime: 0, retry: 1 });
  const data = query.data;
  const isPremium = data !== undefined && data.plan !== 'free';
  const hasFeature = (key: string) => data?.features.some((f) => f.key === key && f.included) === true;
  return { ...query, plan: (data?.plan ?? 'free') as Plan, isPremium, locked: query.isSuccess && !isPremium, hasFeature };
}

// The three plans with their limits and features. They change only when the server changes them, so they are kept for a while.
export function usePlans() {
  return useQuery({ queryKey: queryKeys.subscription.plans(), queryFn: fetchPlans, staleTime: 10 * 60 * 1000 });
}

// How many lab report uploads and fridge scans the account has used on its plan.
export function useUsage() {
  return useQuery({ queryKey: queryKeys.subscription.usage(), queryFn: fetchUsage, staleTime: 0 });
}

export function useUsageEvents() {
  return useQuery({ queryKey: queryKeys.subscription.usageEvents(), queryFn: fetchUsageEvents, staleTime: 0 });
}

export function usePlanHistory() {
  return useQuery({ queryKey: queryKeys.subscription.history(), queryFn: fetchPlanHistory, staleTime: 0 });
}

// After Google Play Billing finishes a purchase: the server checks it with Google and sets the plan. What a plan changes is read again.
export function useVerifyGooglePurchase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { productId: string; purchaseToken: string }) => verifyGooglePurchase(input.productId, input.purchaseToken),
    onSuccess: (plan) => {
      queryClient.setQueryData(queryKeys.subscription.detail(), plan);
      void queryClient.invalidateQueries();
    },
  });
}

// Test only (the server allows these where SUBSCRIPTION_TEST_MODE is true): a plan on, and back to free.
export function useSetTestPlan() {
  const queryClient = useQueryClient();
  const apply = (plan: Subscription) => {
    queryClient.setQueryData(queryKeys.subscription.detail(), plan);
    // What a plan changes (lists, dashboards, usage, history) is read again.
    void queryClient.invalidateQueries();
  };
  const activate = useMutation({ mutationFn: (plan: Exclude<Plan, 'free'>) => testActivate(plan), onSuccess: apply });
  const cancel = useMutation({ mutationFn: testCancel, onSuccess: apply });
  return { activate, cancel };
}
