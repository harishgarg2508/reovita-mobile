import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, getAccessToken } from '@shared/api';

// The weekly timetable. The week (GET /v1/timetable/week) lists the days without their exercises. A day's exercises
// (GET /v1/timetable/days/:day) are fetched only when the person picks that day. A timetable can be built for a fitness
// category (POST /v1/timetable/generate); it runs as a job, and the week is read again when the job is done.
export type BmiBand = 'under' | 'healthy' | 'over' | 'obese';
export type DayKind = 'strength' | 'walk' | 'rest';
export type FitnessGoal = 'general_fitness' | 'mobility' | 'gentle_conditioning' | 'strength';

export interface TimetableExercise {
  exercise_id: string | null;
  // True when the server holds this exercise as done for the day.
  saved_to_cloud?: boolean;
  name: string;
  source: 'free-exercise-db' | 'repdb' | string;
  primary_muscles: string[];
  first_step: string | null;
  instructions: string[];
  image_slot: string | null;
  image_slots: string[];
  sets: number | null;
  reps: string | null;
  rest_seconds: number | null;
}

// One day of the week, without its exercises.
export interface TimetableDay {
  day: string;
  kind: DayKind;
  title: string;
  note: string;
  // How many exercises the day has. A day is done when this many are ticked.
  exercise_count?: number;
}

export interface TimetableWeek {
  // Null when the height or weight is not saved yet.
  bmi: number | null;
  band: BmiBand | null;
  band_label: string | null;
  // Null when the person has not built a timetable; the fixed week is shown then.
  goal: FitnessGoal | null;
  source: 'ai' | 'template' | null;
  previous_week_ended: boolean;
  // The first day of the week: the day the timetable was made (yyyy-mm-dd). Null without a timetable.
  starts_on: string | null;
  days: TimetableDay[];
  disclaimer: string;
}

// One day with its exercises.
export interface TimetableDayDetail extends TimetableDay {
  exercises: TimetableExercise[];
  disclaimer: string;
  // What the sync line says for this day (the server decides the text).
  sync?: { status: 'empty' | 'needs_values' | 'saved'; saved_count: number; missing_values_count: number; message: string };
}

export interface FitnessCategory {
  key: FitnessGoal;
  label: string;
  description: string;
  suggested: boolean;
}

export interface FitnessCategories {
  bmi: number | null;
  band_label: string | null;
  suggested: FitnessGoal | null;
  categories: FitnessCategory[];
}

// The week for the signed-in person: the band and the days, without exercises.
export function useTimetableWeek() {
  return useQuery({
    queryKey: ['timetable', 'week'] as const,
    queryFn: async (): Promise<TimetableWeek> => {
      const { data } = await api.get<TimetableWeek>('/v1/timetable/week');
      return data;
    },
    staleTime: 60_000,
  });
}

// Keeps the exercises marked done for one day as the person's workout log on the server. The list replaces what was saved for that day.
// What the person did for one exercise. Sent with the tick, so the sets and reps are kept with the day's record.
export interface ExerciseLog {
  exercise_id: string;
  sets_done: number | null;
  reps_done: number | null;
}

// Returns the exercise ids the server now holds for the day.
export async function saveDayCompletion(dayName: string, exerciseIds: string[], logs?: ExerciseLog[]): Promise<string[]> {
  const { data } = await api.post<{ saved_exercise_ids: string[] }>(`/v1/timetable/days/${encodeURIComponent(dayName)}/complete`, { exercise_ids: exerciseIds, ...(logs ? { logs } : {}) });
  return data.saved_exercise_ids;
}

// One day with its exercises, fetched for a day name. Shared with useTimetableDay through the same cache key.
export async function fetchTimetableDay(dayName: string): Promise<TimetableDayDetail> {
  const { data } = await api.get<TimetableDayDetail>(`/v1/timetable/days/${encodeURIComponent(dayName)}`);
  return data;
}

export interface TimetableHistory {
  days: { date: string; exercises: { name: string; sets_done: number | null; reps_done: number | null }[] }[];
}

// The exercise logs the server holds, by day, newest first.
export function useTimetableHistory() {
  return useQuery({
    queryKey: ['timetable', 'history'] as const,
    queryFn: async (): Promise<TimetableHistory> => {
      const { data } = await api.get<TimetableHistory>('/v1/timetable/history');
      return data;
    },
    staleTime: 0,
  });
}

// The exercises of one day, fetched when the day is chosen. Nothing is fetched until a day name is given.
export function useTimetableDay(dayName: string | null) {
  return useQuery({
    queryKey: ['timetable', 'day', dayName] as const,
    queryFn: async (): Promise<TimetableDayDetail> => {
      const { data } = await api.get<TimetableDayDetail>(`/v1/timetable/days/${encodeURIComponent(dayName ?? '')}`);
      return data;
    },
    enabled: dayName !== null,
    staleTime: 60_000,
  });
}

// The fitness categories, with the one suggested from the BMI.
export function useFitnessCategories(enabled: boolean) {
  return useQuery({
    queryKey: ['timetable', 'categories'] as const,
    queryFn: async (): Promise<FitnessCategories> => {
      const { data } = await api.get<FitnessCategories>('/v1/timetable/categories');
      return data;
    },
    enabled,
    staleTime: 60_000,
  });
}

// Starts a timetable for the chosen category. Returns the job to follow; the week is read again when it is done.
// Clears the saved timetable (DELETE /v1/timetable). The week then shows "No timetable yet" until a new one is made.
export function useClearTimetable() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      await api.delete('/v1/timetable');
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['timetable'] });
    },
  });
}

export function useGenerateTimetable() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { goal: FitnessGoal; training_days: number; session_minutes: number }): Promise<{ job_id: string }> => {
      const { data } = await api.post<{ job_id: string }>('/v1/timetable/generate', input);
      return data;
    },
    onSuccess: () => {
      // The week and the days change once the job is done; they are read again then.
      void queryClient.invalidateQueries({ queryKey: ['timetable'] });
    },
  });
}

// The credits for the open exercise datasets shown under the timetable (see each licence).
export const CREDITS = [
  'Exercise data: free-exercise-db, public domain.',
  'Exercise data by RepDB (repdb.co).',
];

// The picture of an exercise from the exercise library (GET /v1/exercises/:id/images/:slot), fetched with the person's sign-in.
// Null when the exercise has no picture in the library, so nothing is shown in its place.
export function exerciseImage(exercise: TimetableExercise, slot: string | null = exercise.image_slot): { source: { uri: string; headers: Record<string, string> } } | null {
  if (!exercise.exercise_id || !slot) return null;
  const token = getAccessToken();
  return {
    source: {
      uri: `${api.defaults.baseURL}/v1/exercises/${exercise.exercise_id}/images/${encodeURIComponent(slot)}`,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  };
}

// The goals a person can choose, in the order they are shown.
export const FITNESS_GOALS: FitnessGoal[] = ['general_fitness', 'mobility', 'gentle_conditioning', 'strength'];

// One exercise with all of its pictures and steps (GET /v1/exercises/:id). Fetched when the person opens the exercise.
export interface ExerciseDetail {
  id: string;
  name: string;
  description: string | null;
  instructions: string[];
  images: { slot: string; url: string }[];
  category: string | null;
  level: string | null;
  equipment: string | null;
  body_part: string | null;
  is_bodyweight: boolean | null;
  primary_muscles: string[];
  secondary_muscles: string[];
}

export function useExerciseDetail(exerciseId: string | null) {
  return useQuery({
    queryKey: ['exercise', exerciseId] as const,
    queryFn: async (): Promise<ExerciseDetail> => {
      const { data } = await api.get<ExerciseDetail>(`/v1/exercises/${exerciseId ?? ''}`);
      return data;
    },
    enabled: exerciseId !== null,
    staleTime: 10 * 60_000,
  });
}

// A few exercises from the library for a day that has none planned (GET /v1/exercises). Used for walk and rest days.
export interface ExerciseSuggestion {
  image_slot: string | null;
  id: string;
  name: string;
  source: string;
  category: string | null;
  primary_muscles: string[];
}

export function useExerciseSuggestions(category: string | null) {
  return useQuery({
    queryKey: ['exercise', 'suggestions', category] as const,
    queryFn: async (): Promise<ExerciseSuggestion[]> => {
      const { data } = await api.get<{ items: ExerciseSuggestion[] }>('/v1/exercises', {
        params: { category, level: 'beginner', bodyweight: true, limit: 6 },
      });
      return data.items;
    },
    enabled: category !== null,
    staleTime: 10 * 60_000,
  });
}

// The thumbnail of an exercise from the library: its first picture. Null when the exercise has no picture.
export function exerciseThumbnail(exerciseId: string, slot: string | null): { source: { uri: string; headers: Record<string, string> } } | null {
  if (!slot) return null;
  const token = getAccessToken();
  return {
    source: {
      uri: `${api.defaults.baseURL}/v1/exercises/${exerciseId}/images/${encodeURIComponent(slot)}`,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  };
}

export interface TimetablePlanItem {
  id: string;
  goal: string;
  source: 'ai' | 'template';
  created_at: string;
  ended_at: string | null;
  status: 'current' | 'ended';
}

export interface TimetablePlanDetail {
  id: string;
  goal: string;
  source: 'ai' | 'template';
  created_at: string;
  ended_at: string | null;
  // The report advice this week was built from. Null when the report had none.
  report_advice: { focus: string; notes: string[]; report_id: string; updated_at: string } | null;
  days: {
    day: string;
    date: string | null;
    title: string;
    exercises: { name: string; sets: number | null; reps: string | null; sets_done: number | null; reps_done: number | null; logged: boolean }[];
  }[];
}

export interface TimetablePlanPage {
  plans: TimetablePlanItem[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

// One page of every timetable the person made: the current one first, then the ended ones newest first.
export function useTimetablePlans(page: number, pageSize = 10) {
  return useQuery({
    queryKey: ['timetable', 'plans', page, pageSize] as const,
    queryFn: async (): Promise<TimetablePlanPage> => {
      const { data } = await api.get<TimetablePlanPage>('/v1/timetable/plans', { params: { page, page_size: pageSize } });
      return data;
    },
    staleTime: 0,
    placeholderData: (previous) => previous,
  });
}

// One timetable with its seven days and what was logged on each day.
export function useTimetablePlan(id: string) {
  return useQuery({
    queryKey: ['timetable', 'plan', id] as const,
    queryFn: async (): Promise<TimetablePlanDetail> => {
      const { data } = await api.get<TimetablePlanDetail>(`/v1/timetable/plans/${encodeURIComponent(id)}`);
      return data;
    },
    enabled: id.length > 0,
    staleTime: 0,
  });
}
