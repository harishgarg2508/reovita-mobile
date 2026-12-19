import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Disclaimer } from '@shared/ui/disclaimer';
import { Font, usePalette, useResolvedScheme } from '@shared/ui/theme';

import type { MealScanResult } from '../model/food-scan.types';

const FIT_LABELS: Record<MealScanResult['fit'], string> = {
  light: 'A light meal',
  balanced: 'A balanced meal',
  heavy: 'A hearty meal',
};
const CONFIDENCE_LABELS: Record<MealScanResult['confidence'], string> = {
  low: 'Rough estimate',
  medium: 'Good estimate',
  high: 'Clear photo',
};

const SERVINGS_STEP = 0.5;
const SERVINGS_MIN = 0.5;
const SERVINGS_MAX = 10;

// Multiplies a model amount by the servings the person eats, rounded for display.
const scale = (value: number, servings: number): number => Math.round(value * servings * 10) / 10;

// Meal scan details: photo, estimated nutrition header, mint calories card with servings pill/stepper,
// 3-column macro cards, photo-based estimate note, additional nutrition, on-the-plate items, fit tips, and disclaimer.
export function MealResultView({
  result,
  thumb,
  initialServings = 1,
  onServingsChange,
}: {
  result: MealScanResult;
  thumb?: ReactNode;
  initialServings?: number;
  onServingsChange?: (servings: number) => void;
}) {
  const p = usePalette();
  const scheme = useResolvedScheme();
  const dark = scheme === 'dark';

  const mint = dark ? '#12261B' : '#EEF8F2';
  const mintBadge = dark ? '#183626' : '#E6F5EC';
  const accent = dark ? '#6FD08C' : '#1F6F3F';

  const [servings, setServings] = useState(initialServings);
  const [stepperOpen, setStepperOpen] = useState(false);
  const [servingsInfoOpen, setServingsInfoOpen] = useState(false);

  const updateServings = (next: number) => {
    setServings(next);
    onServingsChange?.(next);
  };

  const total = result.total;
  const kcal = Math.round(total.calories * servings);
  const share = typeof result.share_of_day_pct === 'number' ? Math.min(100, Math.max(0, result.share_of_day_pct * servings)) : null;

  return (
    <View style={styles.wrap}>
      {thumb ? <View style={[styles.hero, { backgroundColor: mint }]}>{thumb}</View> : null}

      <View style={styles.intro}>
        <Text style={[styles.eyebrow, { color: accent }]}>ESTIMATED NUTRITION</Text>
        <Text style={[styles.dish, { color: p.textStrong }]}>{result.dish_name}</Text>
        <Text style={[styles.subtitle, { color: p.muted }]}>
          {CONFIDENCE_LABELS[result.confidence]}
          {result.corrected ? ' · updated with your correction' : ''}
          {share !== null ? ` · ${Math.round(share)}% of daily target` : ''}
        </Text>
      </View>

      {/* Mint Estimated Calories Card */}
      <View style={[styles.calCard, { backgroundColor: mint }]}>
        <View style={styles.calTopRow}>
          <View style={styles.calTextCol}>
            <Text style={[styles.eyebrow, { color: accent }]}>ESTIMATED CALORIES</Text>
            <Text accessibilityLabel={`About ${kcal} calories`} style={[styles.calValue, { color: p.textStrong }]}>
              {kcal.toLocaleString()} kcal
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Adjust servings"
            onPress={() => setStepperOpen((v) => !v)}
            style={({ pressed }) => [styles.servingsBadge, { backgroundColor: mintBadge, opacity: pressed ? 0.78 : 1 }]}>
            <Text style={[styles.servingsBadgeText, { color: accent }]}>
              {servings} {servings === 1 ? 'serving' : 'servings'}
            </Text>
            <Ionicons name={stepperOpen ? 'chevron-up' : 'chevron-down'} size={13} color={accent} />
          </Pressable>
        </View>

        {stepperOpen ? (
          <View style={[styles.servingRow, { borderTopColor: p.border }]}>
            <View style={styles.servingText}>
              <View style={styles.servingTitle}>
                <Text style={[styles.label, { color: p.text }]}>Servings</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="What servings means"
                  accessibilityState={{ expanded: servingsInfoOpen }}
                  hitSlop={10}
                  onPress={() => setServingsInfoOpen((open) => !open)}
                  style={styles.infoBtn}>
                  <Ionicons name={servingsInfoOpen ? 'information-circle' : 'information-circle-outline'} size={18} color={p.muted} />
                </Pressable>
              </View>
              <Text style={[styles.hint, { color: p.muted }]}>Scales every number here</Text>
              {servingsInfoOpen ? (
                <Text style={[styles.hint, { color: p.muted }]}>
                  A serving is one typical portion of this meal, as the photo shows it. Pick how many portions you are eating to scale the numbers.
                </Text>
              ) : null}
            </View>
            <View style={styles.stepper}>
              <StepButton
                label="Use less"
                icon="remove"
                disabled={servings <= SERVINGS_MIN}
                onPress={() => updateServings(Math.max(SERVINGS_MIN, servings - SERVINGS_STEP))}
              />
              <Text accessibilityLabel={`${servings} servings`} style={[styles.servingValue, { color: p.textStrong }]}>
                {servings}
              </Text>
              <StepButton
                label="Use more"
                icon="add"
                disabled={servings >= SERVINGS_MAX}
                onPress={() => updateServings(Math.min(SERVINGS_MAX, servings + SERVINGS_STEP))}
              />
            </View>
          </View>
        ) : null}
      </View>

      {/* 3-column Macro Cards */}
      <View style={styles.macroGrid}>
        <MacroCard label="Protein" value={scale(total.protein_g, servings)} icon="barbell-outline" accent={accent} badgeBg={mintBadge} />
        <MacroCard label="Carbs" value={scale(total.carbs_g, servings)} icon="nutrition-outline" accent={accent} badgeBg={mintBadge} />
        <MacroCard label="Fat" value={scale(total.fat_g, servings)} icon="water-outline" accent={accent} badgeBg={mintBadge} />
      </View>

      {/* Additional nutrition */}
      {result.fiber_g !== undefined ? (
        <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
          <Text style={[styles.eyebrow, { color: accent }]}>ADDITIONAL NUTRITION</Text>
          <Text style={[styles.additionalLine, { color: p.text }]}>
            {scale(result.fiber_g, servings)} g fiber · {scale(result.sugar_g ?? 0, servings)} g sugar · {scale(result.sodium_mg ?? 0, servings)} mg sodium
          </Text>
        </View>
      ) : null}

      {/* On the plate */}
      <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
        <Text style={[styles.label, { color: p.textStrong }]}>On the plate</Text>
        {result.items.map((item, index) => (
          <View
            key={`${item.food}-${index}`}
            style={[styles.itemRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border }]}>
            <View style={styles.itemText}>
              <Text style={[styles.itemName, { color: p.text }]}>{item.food}</Text>
              <Text style={[styles.hint, { color: p.muted }]}>{item.portion}</Text>
            </View>
            <Text style={[styles.itemCal, { color: p.textStrong }]}>{Math.round(item.calories * servings)} kcal</Text>
          </View>
        ))}
      </View>

      {/* Meal fit & tips */}
      <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
        <Text style={[styles.label, { color: p.textStrong }]}>{FIT_LABELS[result.fit]}</Text>
        {result.fit_note ? <Text style={[styles.body, { color: p.muted }]}>{result.fit_note}</Text> : null}
        {result.tips.map((tip) => (
          <Text key={tip} style={[styles.body, { color: p.text }]}>
            • {tip}
          </Text>
        ))}
      </View>

      <Text style={[styles.note, { color: p.muted }]}>{result.estimate_note}</Text>
      <Disclaimer />
    </View>
  );
}

function MacroCard({
  label,
  value,
  icon,
  accent,
  badgeBg,
}: {
  label: string;
  value: number;
  icon: 'barbell-outline' | 'nutrition-outline' | 'water-outline';
  accent: string;
  badgeBg: string;
}) {
  const p = usePalette();
  return (
    <View style={[styles.macroCard, { backgroundColor: p.card, borderColor: p.border }]}>
      <View style={[styles.macroTile, { backgroundColor: badgeBg }]}>
        <Ionicons name={icon} size={17} color={accent} />
      </View>
      <Text style={[styles.macroValue, { color: p.textStrong }]} numberOfLines={1}>
        {value} g
      </Text>
      <Text style={[styles.macroLabel, { color: p.muted }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function StepButton({ label, icon, disabled, onPress }: { label: string; icon: 'add' | 'remove'; disabled: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.stepButton,
        { borderColor: p.border, backgroundColor: p.card, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}>
      <Ionicons name={icon} size={18} color={p.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  hero: { width: '100%', height: 184, borderRadius: 18, overflow: 'hidden' },
  intro: { gap: 5 },
  eyebrow: { fontFamily: Font.bold, fontSize: 11, lineHeight: 15, letterSpacing: 1 },
  dish: { fontFamily: Font.bold, fontSize: 31, lineHeight: 35, letterSpacing: -0.9 },
  subtitle: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19 },
  calCard: { borderRadius: 20, padding: 16, gap: 12 },
  calTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  calTextCol: { flex: 1, minWidth: 0, gap: 2 },
  calValue: { fontFamily: Font.bold, fontSize: 31, lineHeight: 36, letterSpacing: -0.9 },
  servingsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 30,
  },
  servingsBadgeText: { fontFamily: Font.semibold, fontSize: 12, lineHeight: 15 },
  servingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  servingTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoBtn: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  servingText: { flex: 1, minWidth: 0, gap: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepButton: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  servingValue: { minWidth: 32, textAlign: 'center', fontFamily: Font.bold, fontSize: 17 },
  macroGrid: { flexDirection: 'row', gap: 8 },
  macroCard: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 10, gap: 5 },
  macroTile: { width: 29, height: 29, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  macroValue: { fontFamily: Font.bold, fontSize: 17, lineHeight: 23 },
  macroLabel: { fontFamily: Font.medium, fontSize: 11, lineHeight: 15 },
  card: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  additionalLine: { fontFamily: Font.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: Font.bold, fontSize: 15 },
  hint: { fontFamily: Font.regular, fontSize: 12.5, lineHeight: 17 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  itemText: { flex: 1, minWidth: 0 },
  itemName: { fontFamily: Font.semibold, fontSize: 14.5 },
  itemCal: { fontFamily: Font.bold, fontSize: 14 },
  body: { fontFamily: Font.regular, fontSize: 14, lineHeight: 20 },
  note: { fontFamily: Font.regular, fontSize: 12.5, lineHeight: 18 },
});
