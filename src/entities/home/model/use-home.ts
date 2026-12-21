import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchHome } from './home.api';

export function useHome() {
  // One retry, not three: a slow or unreachable server should show the error state, not a skeleton for minutes.
  return useQuery({ queryKey: queryKeys.home.detail(), queryFn: fetchHome, retry: 1 });
}
