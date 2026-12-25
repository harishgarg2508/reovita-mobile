import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, BackHandler, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { queryKeys } from '@shared/api';
import { useCalorieDay, usePlanAnswers } from '@entities/calorie-tracker';
import { tapSelection } from '@shared/lib';
import { FlatDock } from '@shared/ui/bottom-dock';
import { usePalette } from '@shared/ui/theme';
import { useQueryClient } from '@tanstack/react-query';

import { GoalQuiz } from './goal-quiz';
import { PlanSettings } from './plan-settings';
import { TrackerDashboard } from './tracker-dashboard';

// The calorie tracker. Without a plan it asks the quiz questions. With one it shows the day. Its views are the address: ?home=true, ?progress=true, ?settings=true, and an edit of one answer is ?settings=true with goal-edit, diet-edit or focus-edit.
const QUIZ_STEP_BY_QUERY = { 'goal-edit': 0, 'diet-edit': 1, 'focus-edit': 2 } as const;

const HOME: Href = { pathname: '/(app)/calorie-tracker', params: { home: 'true' } } as Href;
const SETTINGS: Href = { pathname: '/(app)/calorie-tracker', params: { settings: 'true' } } as Href;

// The pencil on each answer: step 0 is the goal, 1 the diet, 2 the focus.
const STEP_KEY = ['goal-edit', 'diet-edit', 'focus-edit'] as const;

function editHref(key: keyof typeof QUIZ_STEP_BY_QUERY): Href {
  return { pathname: '/(app)/calorie-tracker', params: { settings: 'true', [key]: 'true' } } as Href;
}

export function CalorieTrackerScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const day = useCalorieDay();
  const answers = usePlanAnswers();
  const router = useRouter();
  const query = useLocalSearchParams<{ home?: string; progress?: string; settings?: string; return?: string; 'goal-edit'?: string; 'diet-edit'?: string; 'focus-edit'?: string }>();
  // Keeps the ?return= the tracker was opened with, so its back button still goes there.
  const homeHref = (query.return ? { pathname: '/(app)/calorie-tracker', params: { home: 'true', return: query.return } } : HOME) as Href;
  const settingsHref = (query.return ? { pathname: '/(app)/calorie-tracker', params: { settings: 'true', return: query.return } } : SETTINGS) as Href;
  const settingsOpen = query.settings === 'true';
  const editKey = (Object.keys(QUIZ_STEP_BY_QUERY) as (keyof typeof QUIZ_STEP_BY_QUERY)[]).find((k) => query[k] === 'true');
  // A bare /calorie-tracker shows Home without rewriting the address. The old redirect replaced a Plan tap with Home
  // whenever the params had not arrived yet, so the first tap went to Home and only the second one opened Plan.

  const progressOpen = query.progress === 'true';
  // The device back button steps back through the tracker's own views (edit, settings or progress) to Home. From Home it
  // behaves as usual, so the next press goes back to the dashboard.
  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        if (editKey) {
          router.replace(settingsHref);
          return true;
        }
        if (settingsOpen || progressOpen) {
          router.replace(homeHref);
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => subscription.remove();
    }, [editKey, settingsOpen, progressOpen, router]),
  );

  // Each time the screen comes into view the day is read again, so a meal scanned since then is counted.
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.calorieTracker.root });
    }, [queryClient]),
  );

  if (day.isPending) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: p.bg }}>
        <ActivityIndicator color={p.accent} />
      </View>
    );
  }

  if (day.isError || !day.data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: p.bg }}>
        <Text style={{ color: p.muted, fontSize: 15, textAlign: 'center' }}>Could not load the calorie tracker. Pull to try again later.</Text>
      </View>
    );
  }

  if (!day.data.target) return <GoalQuiz />;

  if (settingsOpen && editKey) {
    return <GoalQuiz key={editKey} editing initial={answers.data ?? undefined} startStep={QUIZ_STEP_BY_QUERY[editKey]} onClose={() => router.replace(settingsHref)} />;
  }
  if (settingsOpen) {
    return (
      <View style={{ flex: 1, backgroundColor: p.bg }}>
        <PlanSettings
          answers={answers.data ?? null}
          targetCalories={day.data.target.calories}
          onEdit={(step) => router.replace(editHref(STEP_KEY[step]))}
          onBack={() => router.replace(homeHref)}
        />
        <FlatDock
          items={[
            {
              key: 'today',
              label: 'Today',
              focused: false,
              renderIcon: (color) => <Ionicons name="home-outline" size={21} color={color} />,
              onPress: () => {
                tapSelection();
                router.replace(homeHref);
              },
            },
            {
              key: 'progress',
              label: 'Progress',
              focused: false,
              renderIcon: (color) => <Ionicons name="trending-up-outline" size={20} color={color} />,
              onPress: () => {
                tapSelection();
                router.replace({ pathname: '/(app)/calorie-tracker', params: { progress: 'true' } } as Href);
              },
            },
            {
              key: 'log',
              label: 'Log',
              focused: false,
              renderIcon: (color) => <Ionicons name="add-circle-outline" size={22} color={color} />,
              onPress: () => {
                tapSelection();
                router.replace({ pathname: '/(app)/calorie-tracker', params: { home: 'true', log: 'true' } } as Href);
              },
            },
            {
              key: 'meals',
              label: 'Meals',
              focused: false,
              renderIcon: (color) => <Ionicons name="restaurant-outline" size={20} color={color} />,
              onPress: () => {
                tapSelection();
                router.push('/(app)/meal-history' as Href);
              },
            },
            {
              key: 'plan',
              label: 'Plan',
              focused: true,
              renderIcon: (color) => <Ionicons name="options" size={20} color={color} />,
              onPress: () => {},
            },
          ]}
          bottomInset={insets.bottom}
        />
      </View>
    );
  }
  return <TrackerDashboard day={day.data} target={day.data.target} onSettings={() => router.replace({ pathname: '/(app)/calorie-tracker', params: { settings: 'true' } } as Href)} />;
}
