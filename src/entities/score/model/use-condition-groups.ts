import { useQuery } from '@tanstack/react-query';
import { api } from '@shared/api';
import { queryKeys } from '@shared/api/query-keys';

// Awareness only. The levels and the grouping are computed on the server. No amounts or counts are calculated here.
export type ConditionGroups = Record<string, { name: string; amount_set: boolean }[]>;
export type IndicatorLevel = 'healthy' | 'recorded' | 'watch' | 'critical';
export interface ConditionIndicators {
  overall: IndicatorLevel;
  categories: { category: string; level: IndicatorLevel; condition_count: number }[];
}
export type PartLevels = { lifestyle: IndicatorLevel | null; conditions: IndicatorLevel | null; reports: IndicatorLevel | null; total: IndicatorLevel | null };
export interface ConditionAwareness {
  groups: ConditionGroups;
  indicators: ConditionIndicators | null;
  // Level of each score part, computed on the server. Null when the part has no score.
  partLevels: PartLevels | null;
}

export function useConditionGroups() {
  return useQuery({
    queryKey: [...queryKeys.score.root, 'condition-groups'] as const,
    queryFn: async (): Promise<ConditionAwareness> => {
      try {
        const { data } = await api.get<{ condition_groups?: ConditionGroups; indicators?: ConditionIndicators; part_levels?: PartLevels }>('/v1/score');
        return { groups: data.condition_groups ?? {}, indicators: data.indicators ?? null, partLevels: data.part_levels ?? null };
      } catch (err) {
        // No score yet (404): there is nothing to show.
        if ((err as { response?: { status?: number } }).response?.status === 404) return { groups: {}, indicators: null, partLevels: null };
        throw err;
      }
    },
  });
}
