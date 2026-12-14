import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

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
const RING_SIZE = 132;
const RING_WIDTH = 12;

// Multiplies a model amount by the servings the person eats, rounded for display.
const scale = (value: number, servings: number): number => Math.round(value * servings * 10) / 10;

// The answer of Scan My Meal: the photo, the calories as a ring with the macros beside it, servings, what is on the plate, the wellness score,
// how the meal fits the day, and the disclaimer. The amounts are estimates from a photo. Servings only rescale the numbers on this screen.
// thumb is the photo of the meal, shown large at the top.
export function MealResultView({ result, thumb }: { result: MealScanResult; thumb?: ReactNode }) {
  const p = usePalette();
  const [servings, setServings] = useState(1);
  const total = result.total;
  const kcal = Math.round(total.calories * servings);
  // The ring fills by the share of the day when the person's basics are saved; otherwise it is full, and shows the calories alone.
  const share = typeof result.share_of_day_pct === 'number' ? Math.min(100, Math.max(0, result.share_of_day_pct * servings)) : null;
  const circumference = 2 * Math.PI * ((RING_SIZE - RING_WIDTH) / 2);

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

      <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
        <View style={styles.ringRow}>
          <View style={styles.ring} accessibilityLabel={`About ${kcal} calories`}>
            <Svg width={RING_SIZE} height={RING_SIZE}>
              <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={(RING_SIZE - RING_WIDTH) / 2} stroke={p.border} strokeWidth={RING_WIDTH} fill="none" />
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={(RING_SIZE - RING_WIDTH) / 2}
                stroke={p.accent}
                strokeWidth={RING_WIDTH}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={circumference * (1 - (share ?? 100) / 100)}
                transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
              />
            </Svg>
            <View style={styles.ringCentre} pointerEvents="none">
              <Text style={[styles.calValue, { color: p.text }]}>{kcal}</Text>
              <Text style={[styles.hint, { color: p.muted }]}>kcal</Text>
            </View>
          </View>

          <View style={styles.macroList}>
            <MacroRow label="Protein" value={scale(total.protein_g, servings)} colour={MACRO_COLOURS.protein} icon="barbell-outline" />
            <MacroRow label="Carbs" value={scale(total.carbs_g, servings)} colour={MACRO_COLOURS.carbs} icon="nutrition-outline" />
            <MacroRow label="Fat" value={scale(total.fat_g, servings)} colour={MACRO_COLOURS.fat} icon="water-outline" />
          </View>
        </View>

        {share !== null ? (
          <Text style={[styles.hint, { color: p.muted }]}>About {Math.round(share)}% of a day&apos;s calories for your goal.</Text>
        ) : null}

        <View style={[styles.servingRow, { borderTopColor: p.border }]}>
          <View style={styles.servingText}>
            <Text style={[styles.label, { color: p.text }]}>Servings</Text>
            <Text style={[styles.hint, { color: p.muted }]}>Scales every number here</Text>
          </View>
          <View style={styles.stepper}>
            <StepButton
              label="Use less"
              icon="remove"
              disabled={servings <= SERVINGS_MIN}
              onPress={() => setServings((s) => Math.max(SERVINGS_MIN, s - SERVINGS_STEP))}
            />
            <Text accessibilityLabel={`${servings} servings`} style={[styles.servingValue, { color: p.text }]}>
              {servings}
            </Text>
            <StepButton
              label="Use more"
              icon="add"
              disabled={servings >= SERVINGS_MAX}
              onPress={() => setServings((s) => Math.min(SERVINGS_MAX, s + SERVINGS_STEP))}
            />
          </View>
        </View>
      </View>

      {result.health_score != null || result.fiber_g !== undefined ? (
        <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
          {result.health_score != null ? (
            <View style={styles.scoreBlock}>
              <View style={styles.scoreRow}>
                <Text style={[styles.label, { color: p.text }]}>Wellness score</Text>
                <Text style={[styles.scoreValue, { color: p.text }]}>{result.health_score}/10</Text>
              </View>
              <View style={[styles.track, { backgroundColor: p.border }]}>
                <View style={[styles.fill, { backgroundColor: p.accent, width: `${result.health_score * 10}%` }]} />
              </View>
              <Text style={[styles.hint, { color: p.muted }]}>A rough guide to how balanced this meal is for your goal.</Text>
            </View>
          ) : null}
          {result.fiber_g !== undefined ? (
            <View style={styles.tiles}>
              <Tile label="Fiber" value={`${scale(result.fiber_g, servings)} g`} />
              <Tile label="Sugar" value={`${scale(result.sugar_g ?? 0, servings)} g`} />
              <Tile label="Sodium" value={`${scale(result.sodium_mg ?? 0, servings)} mg`} />
            </View>
          ) : null}
        </View>
      ) : null}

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

function MacroRow({ label, value, colour, icon }: { label: string; value: number; colour: string; icon: 'barbell-outline' | 'nutrition-outline' | 'water-outline' }) {
  const p = usePalette();
  return (
    <View style={styles.macroRow}>
      <View style={[styles.macroIcon, { backgroundColor: colour }]}>
        <Ionicons name={icon} size={15} color="#FFFFFF" />
      </View>
      <View style={styles.macroText}>
        <Text style={[styles.macroValue, { color: p.text }]}>{value} g</Text>
        <Text style={[styles.hint, { color: p.muted }]}>{label}</Text>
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
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ring: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
  ringCentre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  calValue: { fontSize: 34, fontWeight: '800' },
  macroList: { flex: 1, minWidth: 0, gap: 10 },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  macroIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  macroText: { flex: 1, minWidth: 0 },
  macroValue: { fontSize: 16, fontWeight: '800' },
  servingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  servingText: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontSize: 15, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  servingValue: { minWidth: 36, textAlign: 'center', fontSize: 18, fontWeight: '800' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingVertical: 10, gap: 2 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  hint: { fontSize: 12.5 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  itemText: { flex: 1, minWidth: 0 },
  itemName: { fontSize: 14.5, fontWeight: '700' },
  itemCal: { fontSize: 14, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  scoreBlock: { gap: 8 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scoreValue: { fontSize: 18, fontWeight: '800' },
  note: { fontSize: 12.5, lineHeight: 18 },
});
