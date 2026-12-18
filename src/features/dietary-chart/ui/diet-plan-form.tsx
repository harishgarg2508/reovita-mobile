import { useMemo, useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { tapSelection } from '@shared/lib';
import { Button } from '@shared/ui';
import { Font, useResolvedScheme } from '@shared/ui/theme';
import { TRACKER_TOKENS, type TrackerTokens } from '@shared/ui/theme/tracker-tokens';

export interface MealTimesChoice {
  breakfast: string;
  lunch: string;
  dinner: string;
}

// The times a person can pick, 24-hour HH:MM in India time.
const OPTIONS: Record<keyof MealTimesChoice, string[]> = {
  breakfast: ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00'],
  lunch: ['11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30'],
  dinner: ['18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30'],
};
const QUESTIONS: { key: keyof MealTimesChoice; question: string }[] = [
  { key: 'breakfast', question: 'When do you usually have breakfast?' },
  { key: 'lunch', question: 'When do you usually have lunch?' },
  { key: 'dinner', question: 'When do you usually have dinner?' },
];
export const DEFAULT_MEAL_TIMES: MealTimesChoice = { breakfast: '08:00', lunch: '13:00', dinner: '20:00' };

// "08:30" as "8:30 am".
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
}

// The three questions about meal times, and the button that asks for the plan.
export function DietPlanForm({
  title,
  subtitle,
  submitLabel,
  failure,
  onSubmit,
}: {
  title: string;
  subtitle: string;
  submitLabel: string;
  failure: string | null;
  onSubmit: (times: MealTimesChoice) => void;
}) {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const [times, setTimes] = useState<MealTimesChoice>(DEFAULT_MEAL_TIMES);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      {QUESTIONS.map(({ key, question }) => (
        <View key={key} style={styles.question}>
          <Text style={styles.questionText}>{question}</Text>
          <View style={styles.chips}>
            {OPTIONS[key].map((value) => {
              const selected = times[key] === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={clockLabel(value)}
                  onPress={() => {
                    tapSelection();
                    setTimes((current) => ({ ...current, [key]: value }));
                  }}
                  style={[styles.chip, selected && styles.chipSelected]}>
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{clockLabel(value)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      {failure ? <Text style={styles.error}>{failure}</Text> : null}
      <Button label={submitLabel} onPress={() => onSubmit(times)} />
    </View>
  );
}

// Shown while the plan is made. The person can leave; they are told when it is ready.
export function DietPlanWaiting({ title, body }: { title: string; body: string }) {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const styles = useMemo(() => makeStyles(t), [t]);
  const [pulse] = useState(() => new Animated.Value(0.35));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.card}>
      <View style={styles.waitRow}>
        <Animated.View style={[styles.waitDot, { opacity: pulse }]} />
        <Animated.View style={[styles.waitDot, { opacity: pulse }]} />
        <Animated.View style={[styles.waitDot, { opacity: pulse }]} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{body}</Text>
    </View>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    card: { backgroundColor: t.card, borderRadius: 20, padding: 16, gap: 12 },
    title: { fontFamily: Font.bold, fontSize: 17, color: t.ink },
    subtitle: { fontFamily: Font.regular, fontSize: 14, lineHeight: 20, color: t.inkMuted },
    question: { gap: 8 },
    questionText: { fontFamily: Font.semibold, fontSize: 14, color: t.ink },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg, borderWidth: 1, borderColor: t.border },
    chipSelected: { backgroundColor: t.accent, borderColor: t.accent },
    chipText: { fontFamily: Font.medium, fontSize: 13, color: t.ink },
    chipTextSelected: { color: t.inkInverse },
    error: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: t.accent },
    waitRow: { flexDirection: 'row', gap: 8 },
    waitDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent },
  });
}
