import { api } from '@shared/api';

export interface WaterDay {
  day: string;
  chunks: boolean[];
  taken_count: number;
  total: number;
}

// The marks for one India day (YYYY-MM-DD). A day with nothing saved has every chunk unmarked.
export async function fetchWaterDay(day: string): Promise<WaterDay> {
  const { data } = await api.get<WaterDay>(`/v1/water-intake/days/${day}`);
  return data;
}

// Saves the marks for one day: one true or false per chunk.
export async function saveWaterDay(day: string, chunks: boolean[]): Promise<WaterDay> {
  const { data } = await api.put<WaterDay>(`/v1/water-intake/days/${day}`, { chunks });
  return data;
}

// Past days, newest first.
export async function fetchWaterHistory(limit = 14): Promise<WaterDay[]> {
  const { data } = await api.get<WaterDay[]>('/v1/water-intake/history', { params: { limit } });
  return data;
}
