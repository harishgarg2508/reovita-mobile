import { api } from '@shared/api';

import type { CalorieDay, DietaryPlanAnswers, DietaryPlanInput } from './calorie-tracker.types';

// The day of the tracker for today (India time), as the server works it out from the plan and the meals scanned.
export async function fetchCalorieDay(): Promise<CalorieDay> {
  const { data } = await api.get<CalorieDay>('/v1/calorie-tracker/day');
  return data;
}

// The answers the latest plan was made from, or null when no plan exists yet.
export async function fetchDietaryPlanAnswers(): Promise<DietaryPlanAnswers | null> {
  try {
    const { data } = await api.get<{ goal: DietaryPlanAnswers['goal']; diet_type: DietaryPlanAnswers['diet_type']; chart: { focus?: DietaryPlanAnswers['focus'] } }>('/v1/dietary-chart');
    return { goal: data.goal, diet_type: data.diet_type, focus: data.chart.focus ?? null };
  } catch (error) {
    if ((error as { response?: { status?: number } }).response?.status === 404) return null;
    throw error;
  }
}

// Asks for the daily plan from the quiz answers. Answers with the job to follow; the plan is ready when the job is done.
export async function requestDietaryPlan(input: DietaryPlanInput): Promise<{ job_id: string }> {
  const { data } = await api.post<{ job_id: string }>('/v1/dietary-chart', input);
  return data;
}
