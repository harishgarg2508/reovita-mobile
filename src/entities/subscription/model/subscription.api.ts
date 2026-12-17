import { api } from '@shared/api';

import type { PlanCard, PlanHistoryEvent, Plan, Subscription, UsageEvent, UsageSummary } from './subscription.types';

export async function fetchSubscription(): Promise<Subscription> {
  const { data } = await api.get<Subscription>('/v1/subscription');
  return data;
}

export async function fetchPlans(): Promise<PlanCard[]> {
  const { data } = await api.get<PlanCard[]>('/v1/subscription/plans');
  return data;
}

export async function fetchUsage(): Promise<UsageSummary> {
  const { data } = await api.get<UsageSummary>('/v1/subscription/usage');
  return data;
}

export async function fetchUsageEvents(): Promise<UsageEvent[]> {
  const { data } = await api.get<UsageEvent[]>('/v1/subscription/usage/events');
  return data;
}

export async function fetchPlanHistory(): Promise<PlanHistoryEvent[]> {
  const { data } = await api.get<PlanHistoryEvent[]>('/v1/subscription/history');
  return data;
}

// Tells the server about a Google Play purchase. The server asks Google about it (the app is never trusted) and sets the plan.
export async function verifyGooglePurchase(productId: string, purchaseToken: string): Promise<Subscription> {
  const { data } = await api.post<Subscription>('/v1/subscription/google/verify', { product_id: productId, purchase_token: purchaseToken });
  return data;
}

// Test only: turns Plus or Pro on for 30 days. The server refuses where test mode is off.
export async function testActivate(plan: Exclude<Plan, 'free'>): Promise<Subscription> {
  const { data } = await api.post<Subscription>('/v1/subscription/test-activate', { plan });
  return data;
}

export async function testCancel(): Promise<Subscription> {
  const { data } = await api.post<Subscription>('/v1/subscription/test-cancel');
  return data;
}
