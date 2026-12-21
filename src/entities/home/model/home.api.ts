import { api } from '@shared/api';

import type { HomeSummary } from './home.types';

export async function fetchHome(): Promise<HomeSummary> {
  // The home summary is small. Fail after 15 seconds rather than keeping the dashboard on its loading skeleton.
  const { data } = await api.get<HomeSummary>('/v1/home', { timeout: 15_000 });
  return data;
}
