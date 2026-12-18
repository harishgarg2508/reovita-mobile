import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSubscription } from '@entities/subscription';
import { Rule, Type, usePalette } from '@shared/ui/theme';

// A small row for the profile: the plan the account is on and a way to open the plans.
// onOpen lets the host close the sheet first; by default the plan list opens directly.
export function PlanCard({ onOpen }: { onOpen?: () => void }) {
  const p = usePalette();
  const router = useRouter();
  const plan = useSubscription();
  const paid = plan.isPremium;
  const name = plan.data?.plan_label ?? 'Free';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Your plan: ${name}. Open the plans`}
      onPress={() => (onOpen ? onOpen() : router.push('/(app)/settings/subscription' as Href))}
      style={[styles.row, { borderColor: p.border }]}>
      <View style={styles.icon}>
        <Ionicons name={paid ? 'diamond' : 'diamond-outline'} size={22} color={p.accent} />
      </View>
      <View style={styles.text}>
        <Text style={[Type.bodyStrong, { color: paid ? p.accent : p.text }]}>{name} plan</Text>
        <Text numberOfLines={2} style={[Type.small, { color: p.muted }]}>
          {paid ? 'See your usage and the other plans.' : 'See the plans and what each one includes.'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={p.muted} />
    </Pressable>
  );
}

// The plan is a row between two thin rules, like the other lists in the app.
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, borderTopWidth: Rule, borderBottomWidth: Rule, minHeight: 44 },
  icon: { width: 28, alignItems: 'center' },
  text: { flex: 1, minWidth: 0, gap: 1 },
});
