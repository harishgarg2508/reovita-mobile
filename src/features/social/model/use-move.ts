import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, queryKeys } from '@shared/api';

// Move has its own terms and its own join. It uses the same username as Social, but nothing here reads or writes Social posts, comments or replies.
export interface MoveTerms {
  version: string;
  minimum_age: number;
  title: string;
  intro: string;
  points: { title: string; body: string }[];
  withdrawal: string;
  agree_label: string;
}

export interface MoveMe {
  joined: boolean;
  move_terms_ok: boolean;
  handle: { handle: string; display_name: string | null } | null;
}

const MOVE = ['move'] as const;

export function useMoveMe() {
  return useQuery({
    queryKey: [...MOVE, 'me'],
    queryFn: async (): Promise<MoveMe> => (await api.get<MoveMe>('/v1/social/move/me')).data,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

export function useMoveTerms() {
  return useQuery({
    queryKey: [...MOVE, 'terms'],
    queryFn: async (): Promise<MoveTerms> => (await api.get<MoveTerms>('/v1/social/move/terms')).data,
    staleTime: Infinity,
  });
}

// Joins Move with a new username. A person who already has a Social username does not choose one again: they only agree to the Move terms.
export function useJoinMove() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { handle: string; displayName?: string; termsVersion: string }) => {
      const { data } = await api.post('/v1/social/move/join', {
        handle: input.handle,
        display_name: input.displayName || undefined,
        accept_terms: true,
        terms_version: input.termsVersion,
      });
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MOVE });
      void queryClient.invalidateQueries({ queryKey: queryKeys.social.root });
    },
  });
}

export function useAcceptMoveTerms() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (termsVersion: string) => {
      const { data } = await api.post('/v1/social/move/terms', { terms_version: termsVersion });
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MOVE });
      void queryClient.invalidateQueries({ queryKey: queryKeys.social.root });
    },
  });
}

// What the Move screens need: whether the person can use Move (a username and the current Move terms), and the Move state for the join panel.
export function useMoveAccess() {
  const move = useMoveMe();
  const ready = !!move.data?.joined && !!move.data?.move_terms_ok;
  return { data: move.data, joined: ready, needsJoin: !!move.data && !ready };
}
