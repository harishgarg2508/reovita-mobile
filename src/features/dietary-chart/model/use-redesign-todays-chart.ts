import { useDietaryChart } from '@entities/dietary-chart';
import { usePlanAnswers } from '@entities/calorie-tracker';

import { DEFAULT_MEAL_TIMES } from '../ui/diet-plan-form';
import { useDietaryChartRequest } from './use-dietary-chart-request';

// Makes today's chart again from the current plan answers and profile guidance. Only runs when the person taps Redesign.
export function useRedesignTodaysChart() {
  const plan = usePlanAnswers();
  const chart = useDietaryChart();
  const make = useDietaryChartRequest();

  const redesign = () => {
    if (!plan.data || !chart.data) return;
    make.request({
      goal: plan.data.goal,
      diet_type: plan.data.diet_type,
      ...(plan.data.focus ? { focus: plan.data.focus } : {}),
      day: 'today',
      meal_times: { ...(chart.data.chart.meal_times ?? DEFAULT_MEAL_TIMES) },
      redesign: true,
    });
  };

  return { redesign, working: make.phase === 'working', failed: make.phase === 'failed', ready: !!plan.data && !!chart.data };
}
