import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { type Plan, usePlans, useSubscription } from '@entities/subscription';
import { Rule, Type, usePalette } from '@shared/ui/theme';

import { PLAN_COPY } from '../model/plan-copy';

// Every plan as a row, for the profile sheet. The plan the account is on is marked. Tapping a row calls onOpen with that plan's key.
export function PlanOptions({ onOpen }: { onOpen: (plan: Plan) => void }) {
  const p = usePalette();
  const plans = usePlans();
  const current = useSubscription();

  if (plans.isPending) return <ActivityIndicator color={p.accent} style={{ marginVertical: 16 }} />;
  if (plans.isError || !plans.data) return <Text style={[Type.small, { color: p.muted }]}>Could not load the plans. Try again in a moment.</Text>;

  return (
    <View>
      {plans.data.map((card) => {
        const isCurrent = card.key === current.plan;
        return (
          <Pressable
            key={card.key}
            accessibilityRole="button"
            accessibilityLabel={`${card.label} plan. ${PLAN_COPY[card.key].tagline}`}
            onPress={() => onOpen(card.key)}
            style={({ pressed }) => [styles.row, { borderColor: p.border }, pressed && { opacity: 0.8 }]}>
            <Ionicons name={isCurrent ? 'diamond' : 'diamond-outline'} size={22} color={isCurrent ? p.accent : p.muted} style={styles.icon} />
            <View style={styles.text}>
              <View style={styles.head}>
                <Text style={[Type.bodyStrong, { color: isCurrent ? p.accent : p.text }]}>{card.label}</Text>
                {isCurrent ? <Text style={[Type.small, { color: p.accent }]}>Your plan</Text> : null}
              </View>
              <Text numberOfLines={2} style={[Type.small, { color: p.muted }]}>
                {PLAN_COPY[card.key].tagline}
              </Text>
              <Text style={[Type.small, { color: p.text }]}>
                {card.limits.reports} lab report uploads · {card.limits.fridge_scan} fridge scans{card.limits.meal_scan !== undefined ? ` · ${card.limits.meal_scan} meal scans` : ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={p.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, borderTopWidth: Rule, minHeight: 44 },
  icon: { width: 28 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
