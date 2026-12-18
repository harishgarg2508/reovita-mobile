import { api } from '@shared/api';

import type { CalorieDay, CaloriePlan, DietaryPlanInput } from './calorie-tracker.types';

// The day of the tracker for today (India time), as the server works it out from the plan and the meals scanned.
export async function fetchCalorieDay(): Promise<CalorieDay> {
  const { data } = await api.get<CalorieDay>('/v1/calorie-tracker/day');
  return data;
}

// The calorie plan (goal, diet, focus and targets), or null when none has been saved yet.
export async function fetchCaloriePlan(): Promise<CaloriePlan | null> {
  const { data } = await api.get<CaloriePlan | null>('/v1/calorie-tracker/plan');
  return data ?? null;
}

// Saves the quiz answers and works out the calorie plan. Synchronous: the saved plan comes back.
export async function saveCaloriePlan(input: DietaryPlanInput): Promise<CaloriePlan> {
  const { data } = await api.put<CaloriePlan>('/v1/calorie-tracker/plan', input);
  return data;
}
