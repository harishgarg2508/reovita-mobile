import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@shared/ui/theme';
import { Disclaimer } from '@shared/ui/disclaimer';

import type { MealScanResult } from '../model/food-scan.types';

const FIT_LABELS: Record<MealScanResult['fit'], string> = { light: 'A light meal', balanced: 'A balanced meal', heavy: 'A hearty meal' };
const CONFIDENCE_LABELS: Record<MealScanResult['confidence'], string> = { low: 'Rough estimate', medium: 'Good estimate', high: 'Clear photo' };

// Macro colours are data colours: each nutrient keeps the same hue on every screen.
const MACRO_COLOURS = { protein: '#E0605A', carbs: '#E09A55', fat: '#5B8FDE' } as const;

const SERVINGS_STEP = 0.5;
const SERVINGS_MIN = 0.5;
const SERVINGS_MAX = 10;

// Multiplies a model amount by the servings the person eats, rounded for display.
const scale = (value: number, servings: number): number => Math.round(value * servings * 10) / 10;

// The answer of Scan My Meal: the photo, the calories card, the 3 macro cards, servings, what is on the plate,
// how the meal fits the day, and the disclaimer. The amounts are estimates from a photo. Servings only rescale the numbers on this screen.
// thumb is the photo of the meal, shown large at the top.
export function MealResultView({ result, thumb, initialServings = 1, onServingsChange }: { result: MealScanResult; thumb?: ReactNode; initialServings?: number; onServingsChange?: (servings: number) => void }) {
  const p = usePalette();
  const [servings, setServings] = useState(initialServings);
  // Each change is passed up, so the servings are saved with the scan.
  const changeServings = (next: number) => {
    setServings(next);
    onServingsChange?.(next);
  };
  const [servingsInfoOpen, setServingsInfoOpen] = useState(false);
  const total = result.total;
  const kcal = Math.round(total.calories * servings);
  const share = typeof result.share_of_day_pct === 'number' ? Math.min(100, Math.max(0, result.share_of_day_pct * servings)) : null;

  return (
    <View style={styles.wrap}>
      {thumb ? <View style={[styles.hero, { backgroundColor: p.surface, borderColor: p.border }]}>{thumb}</View> : null}

      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          <Text style={[styles.dish, { color: p.text }]}>{result.dish_name}</Text>
          <Text style={[styles.hint, { color: p.muted }]}>
            {CONFIDENCE_LABELS[result.confidence]}
            {result.corrected ? ' · updated with your correction' : ''}
          </Text>
        </View>
      </View>

      {/* Full-width Calories card */}
      <View style={[styles.calCard, { backgroundColor: p.card, borderColor: p.border }]}>
        <View style={[styles.calBadge, { backgroundColor: p.surface }]}>
          <Ionicons name="flame" size={22} color={p.textStrong} />
        </View>
        <View style={styles.calTextCol}>
          <Text style={[styles.hint, { color: p.muted }]}>Calories</Text>
          <Text accessibilityLabel={`About ${kcal} calories`} style={[styles.calValue, { color: p.textStrong }]}>
            {kcal.toLocaleString()}
          </Text>
        </View>
      </View>

      {/* 3-column Macro cards */}
      <View style={styles.macroGrid}>
        <MacroCard label="Protein" value={scale(total.protein_g, servings)} colour={MACRO_COLOURS.protein} icon="barbell" />
        <MacroCard label="Carbs" value={scale(total.carbs_g, servings)} colour={MACRO_COLOURS.carbs} icon="nutrition" />
        <MacroCard label="Fats" value={scale(total.fat_g, servings)} colour={MACRO_COLOURS.fat} icon="water" />
      </View>

      <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
        {share !== null ? (
          <Text style={[styles.hint, { color: p.muted }]}>About {Math.round(share)}% of a day&apos;s calories for your goal.</Text>
        ) : null}

        <View style={[styles.servingRow, share === null && { borderTopWidth: 0, paddingTop: 0 }, { borderTopColor: p.border }]}>
          <View style={styles.servingText}>
            <View style={styles.servingTitle}>
              <Text style={[styles.label, { color: p.text }]}>Servings</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="What servings means"
                accessibilityState={{ expanded: servingsInfoOpen }}
                hitSlop={12}
                onPress={() => setServingsInfoOpen((open) => !open)}
                style={styles.infoBtn}>
                <Ionicons name={servingsInfoOpen ? "information-circle" : "information-circle-outline"} size={20} color={p.muted} />
              </Pressable>
            </View>
            <Text style={[styles.hint, { color: p.muted }]}>Scales every number here</Text>
            {servingsInfoOpen ? (
              <Text style={[styles.hint, { color: p.muted }]}>
                A serving is one typical portion of this meal, as the photo shows it. Pick how many portions you are eating: calories, protein, carbs, fat, fiber, sugar and sodium are multiplied by that number. The photo and the food list stay the same.
              </Text>
            ) : null}
          </View>
          <View style={styles.stepper}>
            <StepButton
              label="Use less"
              icon="remove"
              disabled={servings <= SERVINGS_MIN}
              onPress={() => changeServings(Math.max(SERVINGS_MIN, servings - SERVINGS_STEP))}
            />
            <Text accessibilityLabel={`${servings} servings`} style={[styles.servingValue, { color: p.text }]}>
              {servings}
            </Text>
            <StepButton
              label="Use more"
              icon="add"
              disabled={servings >= SERVINGS_MAX}
              onPress={() => changeServings(Math.min(SERVINGS_MAX, servings + SERVINGS_STEP))}
            />
          </View>
        </View>

        {result.fiber_g !== undefined ? (
          <View style={[styles.tiles, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, paddingTop: 12 }]}>
            <Tile label="Fiber" value={`${scale(result.fiber_g, servings)} g`} />
            <Tile label="Sugar" value={`${scale(result.sugar_g ?? 0, servings)} g`} />
            <Tile label="Sodium" value={`${scale(result.sodium_mg ?? 0, servings)} mg`} />
          </View>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
        <Text style={[styles.label, { color: p.text }]}>On the plate</Text>
        {result.items.map((item, index) => (
          <View key={`${item.food}-${index}`} style={[styles.itemRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border }]}>
            <View style={styles.itemText}>
              <Text style={[styles.itemName, { color: p.text }]}>{item.food}</Text>
              <Text style={[styles.hint, { color: p.muted }]}>{item.portion}</Text>
            </View>
            <Text style={[styles.itemCal, { color: p.text }]}>{Math.round(item.calories * servings)} kcal</Text>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
        <Text style={[styles.label, { color: p.text }]}>{FIT_LABELS[result.fit]}</Text>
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

function MacroCard({ label, value, colour, icon }: { label: string; value: number; colour: string; icon: 'barbell' | 'nutrition' | 'water' }) {
  const p = usePalette();
  return (
    <View style={[styles.macroCard, { backgroundColor: p.card, borderColor: p.border }]}>
      <Ionicons name={icon} size={18} color={colour} />
      <View style={styles.macroText}>
        <Text style={[styles.hint, { color: p.muted }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.macroValue, { color: p.textStrong }]} numberOfLines={1}>{value}g</Text>
      </View>
    </View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const p = usePalette();
  return (
    <View style={[styles.tile, { backgroundColor: p.surface, borderColor: p.border }]}>
      <Text style={[styles.macroValue, { color: p.text }]}>{value}</Text>
      <Text style={[styles.hint, { color: p.muted }]}>{label}</Text>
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
      style={({ pressed }) => [styles.stepButton, { borderColor: p.border, backgroundColor: p.surface, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}>
      <Ionicons name={icon} size={18} color={p.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  // The photo is large, in a rounded frame, with a 4:3 shape like a camera frame.
  hero: { width: '100%', aspectRatio: 4 / 3, borderRadius: 24, overflow: 'hidden', borderWidth: 1 },
  titleRow: { paddingHorizontal: 4 },
  titleText: { gap: 2 },
  dish: { fontSize: 24, fontWeight: '800' },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  calCard: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  calBadge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  calTextCol: { flex: 1, minWidth: 0, gap: 1 },
  calValue: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6 },
  macroGrid: { flexDirection: 'row', gap: 10 },
  macroCard: { flex: 1, borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  macroText: { flex: 1, minWidth: 0, gap: 1 },
  macroValue: { fontSize: 16, fontWeight: '800' },
  servingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  servingTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  servingText: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontSize: 15, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  servingValue: { minWidth: 36, textAlign: 'center', fontSize: 18, fontWeight: '800' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingVertical: 10, gap: 2 },
  hint: { fontSize: 12.5 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  itemText: { flex: 1, minWidth: 0 },
  itemName: { fontSize: 14.5, fontWeight: '700' },
  itemCal: { fontSize: 14, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  note: { fontSize: 12.5, lineHeight: 18 },
});
