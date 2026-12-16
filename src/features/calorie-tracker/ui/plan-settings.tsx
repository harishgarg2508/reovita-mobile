import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DietaryPlanAnswers } from '@entities/calorie-tracker';
import { tapSelection } from '@shared/lib';
import { Font, useResolvedScheme } from '@shared/ui/theme';

import { DIETS, FOCUSES, GOALS } from './goal-quiz';
import { TRACKER_TOKENS, type TrackerTokens } from './tracker.tokens';

// The question each setting belongs to in the quiz, so an edit opens on the right slide.
const STEP = { goal: 0, diet: 1, focus: 2 } as const;

// The plan settings: the answers the plan was made from. Tapping any row opens the quiz on that question.
export function PlanSettings({
  answers,
  targetCalories,
  onEdit,
  onBack,
}: {
  answers: DietaryPlanAnswers | null;
  targetCalories?: number | null;
  onEdit: (step: number) => void;
  onBack: () => void;
}) {
  const scheme = useResolvedScheme();
  const t = TRACKER_TOKENS[scheme];
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(t), [t]);

  const rows: {
    key: string;
    title: string;
    value: string | undefined;
    step: number;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { key: 'goal', title: 'Goal', value: GOALS.find((g) => g.value === answers?.goal)?.label, step: STEP.goal, icon: 'trending-up-outline' },
    { key: 'diet', title: 'Diet', value: DIETS.find((d) => d.value === answers?.diet_type)?.label, step: STEP.diet, icon: 'restaurant-outline' },
    {
      key: 'focus',
      title: 'What you want to accomplish',
      value: FOCUSES.find((f) => f.value === answers?.focus)?.label,
      step: STEP.focus,
      icon: 'sparkles-outline',
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {/* Header stays fixed at the top; only the content below scrolls. */}
      <View style={[styles.page, { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: 0 }]}>
        <View style={styles.appHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            onPress={() => {
              tapSelection();
              onBack();
            }}
            style={({ pressed }) => [styles.backTile, pressed && styles.pressed]}>
            <Ionicons name="chevron-back" size={20} color={t.accent} />
          </Pressable>
          <Text style={styles.headerTitle}>Plan settings</Text>
          <View style={styles.headerSpacer} />
        </View>
      </View>
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: 8, paddingBottom: Math.max(insets.bottom, 20) + 24 },
      ]}
      showsVerticalScrollIndicator={false}>

      <View style={styles.intro}>
        <Text style={styles.eyebrow}>YOUR PREFERENCES</Text>
        <Text style={styles.pageTitle}>Plan settings</Text>
        <Text style={styles.pageSubtitle}>Review the goal and preferences behind your daily plan.</Text>
      </View>

      {typeof targetCalories === 'number' ? (
        <View style={styles.mintCard}>
          <Text style={styles.eyebrow}>CURRENT PLAN</Text>
          <Text style={styles.planValue}>{targetCalories.toLocaleString()} kcal / day</Text>
          <Text style={styles.planSub}>Daily calorie target</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        {rows.map((row, index) => (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${row.title}`}
            onPress={() => {
              tapSelection();
              onEdit(row.step);
            }}
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.rowBorder,
              pressed && styles.pressed,
            ]}>
            <View style={styles.rowIconTile}>
              <Ionicons name={row.icon} size={20} color={t.accent} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{row.title}</Text>
              <Text style={styles.rowValue}>{row.value ?? 'Not set yet'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={t.inkMuted} />
          </Pressable>
        ))}
      </View>

      <View style={styles.guideCard}>
        <Ionicons name="information-circle-outline" size={20} color={t.accent} style={styles.guideIcon} />
        <View style={styles.guideText}>
          <Text style={styles.guideTitle}>Use this as a guide</Text>
          <Text style={styles.guideBody}>
            This tracker is for informational purposes only. Consult a qualified medical professional for clinical decisions.
          </Text>
        </View>
      </View>
    </ScrollView>
    </View>
  );
}

function makeStyles(t: TrackerTokens) {
  return StyleSheet.create({
    page: {
      paddingHorizontal: 22,
      gap: 16,
    },
    appHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    backTile: {
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: t.mint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontFamily: Font.semibold,
      fontSize: 17,
      lineHeight: 23,
      color: t.ink,
    },
    headerSpacer: {
      width: 36,
    },
    intro: {
      gap: 5,
    },
    eyebrow: {
      fontFamily: Font.bold,
      fontSize: 11,
      lineHeight: 15,
      letterSpacing: 1,
      color: t.accent,
    },
    pageTitle: {
      fontFamily: Font.bold,
      fontSize: 31,
      lineHeight: 36,
      letterSpacing: -0.9,
      color: t.ink,
    },
    pageSubtitle: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 19,
      color: t.inkMuted,
    },
    mintCard: {
      backgroundColor: t.mint,
      borderRadius: 20,
      padding: 16,
      gap: 4,
    },
    planValue: {
      fontFamily: Font.bold,
      fontSize: 31,
      lineHeight: 37,
      letterSpacing: -0.8,
      color: t.ink,
    },
    planSub: {
      fontFamily: Font.regular,
      fontSize: 13,
      lineHeight: 18,
      color: t.inkMuted,
    },
    card: {
      backgroundColor: t.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 16,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 68,
      paddingVertical: 12,
    },
    rowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.border,
    },
    rowIconTile: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: t.mintBadge,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowText: {
      flex: 1,
      gap: 2,
    },
    rowTitle: {
      fontFamily: Font.semibold,
      fontSize: 15,
      lineHeight: 20,
      color: t.ink,
    },
    rowValue: {
      fontFamily: Font.regular,
      fontSize: 13.5,
      lineHeight: 18,
      color: t.inkMuted,
    },
    guideCard: {
      backgroundColor: t.mint,
      borderRadius: 16,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    guideIcon: {
      marginTop: 2,
    },
    guideText: {
      flex: 1,
      gap: 3,
    },
    guideTitle: {
      fontFamily: Font.bold,
      fontSize: 13.5,
      lineHeight: 18,
      color: t.accent,
    },
    guideBody: {
      fontFamily: Font.regular,
      fontSize: 12.5,
      lineHeight: 18,
      color: t.inkMuted,
    },
    pressed: {
      opacity: 0.78,
    },
  });
}
