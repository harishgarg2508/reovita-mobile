import { api } from '@shared/api';

import type { ProfileUpdate, ProfileView, RefreshArea, ReportSummary } from './unified-profile.types';

// The latest value of each biomarker. 404 until a report is confirmed, which the screen shows as an empty state.
export async function fetchProfile(): Promise<ProfileView | null> {
  try {
    const { data } = await api.get<ProfileView>('/v1/health/profile');
    return data;
  } catch (error) {
    if ((error as { response?: { status?: number } }).response?.status === 404) return null;
    throw error;
  }
}

// Updates the plan from the newest report summary the person already has. No upload.
export async function refreshProfileGuidance(areas?: RefreshArea[]): Promise<ProfileView> {
  const { data } = await api.post<ProfileView>('/v1/health/profile/refresh', areas?.length ? { areas } : {});
  return data;
}

// What changed after each confirmed report, newest first.
export async function fetchProfileUpdates(limit = 20): Promise<ProfileUpdate[]> {
  const { data } = await api.get<ProfileUpdate[]>('/v1/health/profile/updates', { params: { limit } });
  return data;
}

// The summary of one report, or null while it has none yet.
export async function fetchReportSummary(reportId: string): Promise<ReportSummary | null> {
  try {
    const { data } = await api.get<ReportSummary>(`/v1/health/profile/reports/${reportId}/summary`);
    return data;
  } catch (error) {
    if ((error as { response?: { status?: number } }).response?.status === 404) return null;
    throw error;
  }
}
