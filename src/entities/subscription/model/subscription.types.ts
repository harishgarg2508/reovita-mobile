// The three plans. The server decides each one's limits and features; the app only shows them.
export type Plan = 'free' | 'plus' | 'pro';

export const PLAN_ORDER: Plan[] = ['free', 'plus', 'pro'];

export interface SubscriptionFeature {
  key: string;
  label: string;
  included: boolean;
}

export interface PlanLimits {
  reports: number;
  fridge_scan: number;
  meal_scan: number;
}

// The plan of this account and what it includes. test_mode: the server has the test buttons on (no payment is taken).
export interface Subscription {
  plan: Plan;
  plan_label: string;
  limits: PlanLimits;
  premium: boolean;
  current_period_end: string | null;
  features: SubscriptionFeature[];
  // Where the plan comes from: test, google_play, or null (free). auto_renewing: it renews by itself until cancelled in the store.
  provider: string | null;
  auto_renewing: boolean;
  test_mode: boolean;
  // What is needed to buy a plan (google_play is null where the server has no billing set up) and the store page where it is managed.
  billing?: {
    google_play: { package_name: string; products: string[]; account_id: string | null } | null;
    manage_url: string | null;
  };
}

// One plan as the plan screens list it: its limits and the features it includes.
export interface PlanCard {
  key: Plan;
  label: string;
  limits: PlanLimits;
  features: { key: string; label: string }[];
}

export interface UsageCounter {
  used: number;
  limit: number;
  remaining: number;
}

export interface UsageSummary {
  plan: Plan;
  plan_label: string;
  usage: { reports: UsageCounter; fridge_scan: UsageCounter; meal_scan: UsageCounter };
}

// One credit used: a lab report upload or a fridge scan that succeeded. No report or scan id.
export interface UsageEvent {
  feature: 'reports' | 'fridge_scan' | 'meal_scan';
  credits: number;
  plan: Plan;
  created_at: string;
}

// One line of plan history.
export interface PlanHistoryEvent {
  plan: Plan;
  provider: string | null;
  event: string;
  created_at: string;
}
