import { api } from '@shared/api';

import type { DietaryChartData, DietaryChartHistoryItem, DietaryChartResponse } from './dietary-chart.types';

// The newest chart the person has, or null when none has been made yet.
export async function fetchDietaryChart(): Promise<DietaryChartResponse | null> {
  try {
    const { data } = await api.get<DietaryChartResponse>('/v1/dietary-chart');
    return data;
  } catch (error) {
    if ((error as { response?: { status?: number } }).response?.status === 404) return null;
    throw error;
  }
}

// One chart a day, newest first. Each item has the day it was made on (YYYY-MM-DD, India time). limit is how many days to read.
export async function fetchDietaryHistory(limit = 60): Promise<DietaryChartHistoryItem[]> {
  const { data } = await api.get<DietaryChartHistoryItem[]>('/v1/dietary-chart/history', { params: { limit } });
  return data;
}

// The chart made on one day, by its id.
export async function fetchDietaryChartById(id: string): Promise<DietaryChartResponse> {
  const { data } = await api.get<DietaryChartResponse>(`/v1/dietary-chart/${id}`);
  return data;
}

// Asks for today's chart from the calorie plan's answers. Answers with a job to follow; the server reuses today's chart when the answers match.
// What the person asks for: the plan settings, the day, their meal times, and whether to make it again (Redesign).
export interface DietaryChartRequest {
  goal: string;
  diet_type: string;
  focus?: string;
  day?: 'today' | 'tomorrow';
  meal_times?: { breakfast: string; lunch: string; dinner: string };
  redesign?: boolean;
}

export async function requestDietaryChart(input: DietaryChartRequest): Promise<{ job_id: string }> {
  const { data } = await api.post<{ job_id: string }>('/v1/dietary-chart', input);
  return data;
}

// One meal's option of a chart, with its earlier options. Only that meal is read, not the whole chart.
export interface DietaryAlternativeView {
  slot: string;
  option: NonNullable<DietaryChartData['alternatives']>[string] | null;
  alternatives_used: number;
}

export async function fetchDietaryAlternative(chartId: string, slot: string): Promise<DietaryAlternativeView> {
  const { data } = await api.get<DietaryAlternativeView>(`/v1/dietary-chart/${chartId}/alternatives/${encodeURIComponent(slot)}`);
  return data;
}

// Asks for another option for one meal of a chart. Answers with a job to follow; the option is kept with the chart.
export async function requestDietaryAlternative(chartId: string, slot: string, source: 'ai' | 'fridge' = 'ai'): Promise<{ job_id: string }> {
  const { data } = await api.post<{ job_id: string }>(`/v1/dietary-chart/${chartId}/alternatives`, { slot, source });
  return data;
}
