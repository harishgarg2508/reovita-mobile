import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchCalorieDay } from './calorie-tracker.api';

// Today's tracker. It is read again each time the screen comes into view, so a meal scanned meanwhile shows at once.
export function useCalorieDay() {
  return useQuery({ queryKey: queryKeys.calorieTracker.day(), queryFn: fetchCalorieDay, staleTime: 0 });
}
