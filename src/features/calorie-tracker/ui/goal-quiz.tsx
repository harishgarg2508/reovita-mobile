import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DietFocus, DietaryGoal, DietType } from '@entities/calorie-tracker';
import { Button } from '@shared/ui';
import { usePalette } from '@shared/ui/theme';

import { useCaloriePlanRequest } from '../model/use-calorie-plan-request';
import { TrackerHeader } from './tracker-header';

type IconName = keyof typeof Ionicons.glyphMap;

export const GOALS: { value: DietaryGoal; label: string; icon: IconName }[] = [
  { value: 'lose_weight', label: 'Lose weight', icon: 'trending-down-outline' },
  { value: 'stay_healthy', label: 'Maintain weight', icon: 'remove-outline' },
  { value: 'build_muscle', label: 'Gain weight', icon: 'trending-up-outline' },
];

export const DIETS: { value: DietType; label: string }[] = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'non_vegetarian', label: 'Non-vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'jain', label: 'Jain' },
];

export const FOCUSES: { value: DietFocus; label: string; icon: IconName }[] = [
  { value: 'eat_healthier', label: 'Eat and live healthier', icon: 'leaf-outline' },
  { value: 'more_energy', label: 'Boost my energy and mood', icon: 'flash-outline' },
  { value: 'stay_consistent', label: 'Stay motivated and consistent', icon: 'calendar-outline' },
  { value: 'feel_better_about_body', label: 'Feel better about my body', icon: 'heart-outline' },
];

// The words the person sees for each reason a plan could not be made. The server sends one of these codes.
const FAILURES: Record<string, string> = {
  basics_missing: 'Add your height and weight in your profile first, then try again.',
  llm_consent_required: 'Allow AI processing in your consents first, then try again.',
  goal_not_suitable: 'That goal does not suit your BMI. Pick another goal.',
  consent_required: 'Allow health data use in your consents first, then try again.',
  profile_incomplete: 'Finish your health profile first, then try again.',
  rate_limited: 'You have made many plans today. Try again tomorrow.',
};

const FAILURE_FALLBACK = 'The plan could not be made just now. Please try again.';

// Slide 0 to 2 are the questions; slide 3 works out the plan. Each answer is kept until the plan is asked for.
const QUESTION_COUNT = 3;

interface Option {
  value: string;
  label: string;
  icon?: IconName;
}

// Lays the answers out as one slide: a title, an optional line, and the options to pick from.
function Slide({ title, hint, options, selected, onSelect }: { title: string; hint?: string; options: Option[]; selected: string | undefined; onSelect: (value: string) => void }) {
  const p = usePalette();
  return (
    <View style={styles.slide}>
      <Text style={[styles.question, { color: p.text }]}>{title}</Text>
      {hint ? <Text style={[styles.hint, { color: p.muted }]}>{hint}</Text> : null}
      <View style={styles.options}>
        {options.map((option) => {
          const on = option.value === selected;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(option.value)}
              style={[styles.option, { borderColor: on ? p.accent : p.border, backgroundColor: p.card }]}>
              {option.icon ? <Ionicons name={option.icon} size={20} color={on ? p.accent : p.muted} /> : null}
              <Text style={[styles.optionLabel, { color: p.text }]}>{option.label}</Text>
              <View style={[styles.dot, { borderColor: on ? p.accent : p.border }]}>
                {on ? <View style={[styles.dotInner, { backgroundColor: p.accent }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// The quiz shown before the first plan: three questions, then the plan is worked out and the tracker opens on it.
export interface QuizStart {
  goal?: DietaryGoal;
  diet_type?: DietType;
  focus?: DietFocus | null;
}

// initial: the answers to start from (editing a plan); startStep: the question to open on; onClose: leaves the quiz once the new plan is ready (or on back from the first question).
// editing: opened from a plan setting. Only that one question shows, with no progress bar, and its button updates the plan at once.
export function GoalQuiz({ initial, startStep = 0, onClose, editing = false }: { initial?: QuizStart; startStep?: number; onClose?: () => void; editing?: boolean }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const plan = useCaloriePlanRequest();
  const [step, setStep] = useState(startStep);
  const [goal, setGoal] = useState<DietaryGoal | undefined>(initial?.goal);
  const [diet, setDiet] = useState<DietType | undefined>(initial?.diet_type);
  const [focus, setFocus] = useState<DietFocus | undefined>(initial?.focus ?? undefined);

  useEffect(() => {
    if (plan.phase === 'done') onClose?.();
  }, [plan.phase, onClose]);

  const working = step === QUESTION_COUNT;
  const answered = step === 0 ? goal : step === 1 ? diet : focus;
  // Editing: the saved answer for the question that is open. Update stays off until it changes.
  const saved = step === 0 ? initial?.goal : step === 1 ? initial?.diet_type : (initial?.focus ?? undefined);
  const unchanged = editing && answered === saved;
  const progress = working ? 1 : (step + 1) / QUESTION_COUNT;

  function next() {
    if (editing) {
      // A plan saved without a focus still updates: the focus is sent only when one is set.
      if (!goal || !diet) return;
      setStep(QUESTION_COUNT);
      plan.request({ goal, diet_type: diet, ...(focus ? { focus } : {}) });
      return;
    }
    if (step < QUESTION_COUNT - 1) {
      setStep(step + 1);
      return;
    }
    if (goal && diet && focus) {
      setStep(QUESTION_COUNT);
      plan.request({ goal, diet_type: diet, focus });
    }
  }

  function back() {
    if (working) {
      plan.reset();
      setStep(editing ? startStep : QUESTION_COUNT - 1);
    } else if (step > 0) {
      setStep(step - 1);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: p.bg }} contentContainerStyle={[styles.page, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <TrackerHeader title={editing ? 'Edit plan' : 'Your plan'} onBack={editing || step === 0 ? onClose : back} />
      {editing ? null : (
        <View style={[styles.track, { backgroundColor: p.border }]}>
          <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: p.accent }]} />
        </View>
      )}

      {step === 0 ? <Slide title="What is your goal?" hint="This helps us work out a daily plan for your calories and nutrients." options={GOALS} selected={goal} onSelect={(v) => setGoal(v as DietaryGoal)} /> : null}
      {step === 1 ? <Slide title="Do you follow a specific diet?" options={DIETS} selected={diet} onSelect={(v) => setDiet(v as DietType)} /> : null}
      {step === 2 ? <Slide title="What would you like to accomplish?" options={FOCUSES} selected={focus} onSelect={(v) => setFocus(v as DietFocus)} /> : null}

      {working ? (
        <View style={styles.working}>
          {plan.phase === 'failed' ? (
            <>
              <Text style={[styles.question, { color: p.text }]}>We could not make your plan</Text>
              <Text style={[styles.hint, { color: p.red }]}>{FAILURES[plan.failure ?? ''] ?? FAILURE_FALLBACK}</Text>
              <Button label="Try again" onPress={back} />
            </>
          ) : (
            <>
              <ActivityIndicator color={p.accent} />
              <Text style={[styles.question, { color: p.text }]}>Working out your daily plan</Text>
              <Text style={[styles.hint, { color: p.muted }]}>This takes a few seconds. Your calories and nutrients will show here.</Text>
            </>
          )}
        </View>
      ) : (
        <View style={styles.footer}>
          <Button label={editing ? 'Update my plan' : step === QUESTION_COUNT - 1 ? 'Make my plan' : 'Continue'} disabled={!answered || unchanged || (editing && (!goal || !diet))} onPress={next} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 20, paddingBottom: 40 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  slide: { gap: 14, paddingTop: 8 },
  question: { fontSize: 22, fontWeight: '700' },
  hint: { fontSize: 15, lineHeight: 21 },
  options: { gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderWidth: 1 },
  optionLabel: { flex: 1, fontSize: 16, fontWeight: '600' },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dotInner: { width: 10, height: 10, borderRadius: 5 },
  footer: { paddingTop: 12 },
  working: { alignItems: 'center', gap: 14, paddingTop: 40 },
});
