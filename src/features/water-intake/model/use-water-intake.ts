import { useCallback } from 'react';

import { useSaveWaterDay, useWaterDay } from '@entities/water-intake';

// The chunks marked for one day, read from the server, and a toggle that saves them.
export function useWaterIntake(day: string, count: number) {
  const query = useWaterDay(day);
  const save = useSaveWaterDay(day);
  const taken: boolean[] = query.data && query.data.chunks.length === count ? query.data.chunks : Array.from({ length: count }, () => false);

  const toggle = useCallback(
    (index: number) => {
      const next = taken.map((value, position) => (position === index ? !value : value));
      save.mutate(next);
    },
    [save, taken],
  );

  return { taken, ready: query.isSuccess, toggle };
}
