import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Plan, usePlanHistory, useUsage, useUsageEvents } from '@entities/subscription';
import { ScreenHeader } from '@shared/ui';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Rule, Type, usePalette } from '@shared/ui/theme';

import { UsageBar } from './usage-bar';

const PLAN_NAME: Record<Plan, string> = { free: 'Free', plus: 'Plus', pro: 'Pro' };
const USAGE_FEATURE_LABEL: Record<string, string> = { reports: 'Lab report upload', fridge_scan: 'Fridge scan', meal_scan: 'Meal scan' };

// What the account has used and the log behind it: each credit, and each change of plan. Nothing here names a report or a scan.
const EVENT_TEXT: Record<string, string> = {
  activated: 'Turned on (test)',
  cancelled: 'Went back to Free (test)',
  active: 'Active on Google Play',
  ended: 'Ended on Google Play',
};

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function UsageLogScreen() {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const usage = useUsage();
  const events = useUsageEvents();
  const history = usePlanHistory();
  const back = () => goBackOr(router, '/(app)/subscription' as Href);

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <ScreenHeader style={styles.bar} onBack={back} title="Usage" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        {usage.data ? (
          <View style={styles.block}>
            <Text style={[Type.bodyStrong, { color: p.text }]}>{usage.data.plan_label} plan</Text>
            <UsageBar label="Lab report uploads" counter={usage.data.usage.reports} />
            <UsageBar label="Fridge scans" counter={usage.data.usage.fridge_scan} />
            {usage.data.usage.meal_scan ? <UsageBar label="Meal scans" counter={usage.data.usage.meal_scan} /> : null}
            <Text style={[Type.small, { color: p.muted }]}>
              Only uploads and scans that succeeded are counted. A failed one uses no credit. Deleting a report does not give its credit back.
            </Text>
          </View>
        ) : usage.isPending ? (
          <ActivityIndicator color={p.accent} />
        ) : (
          <Text style={[Type.small, { color: p.muted }]}>Could not load your usage. Try again in a moment.</Text>
        )}

        <View style={styles.block}>
          <Text style={[Type.bodyStrong, { color: p.text }]}>Credits used</Text>
          {events.isPending ? <ActivityIndicator color={p.accent} /> : null}
          {events.data && events.data.length === 0 ? <Text style={[Type.small, { color: p.muted }]}>No credits used yet.</Text> : null}
          {(events.data ?? []).map((row, i) => (
            <View key={`${row.created_at}-${i}`} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={[Type.body, { color: p.text }]}>{USAGE_FEATURE_LABEL[row.feature] ?? 'Scan'}</Text>
                <Text style={[Type.small, { color: p.muted }]}>
                  {when(row.created_at)} · {PLAN_NAME[row.plan]} plan
                </Text>
              </View>
              <Text style={[Type.small, { color: p.text }]}>
                {row.credits} {row.credits === 1 ? 'credit' : 'credits'}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.block}>
          <Text style={[Type.bodyStrong, { color: p.text }]}>Plan history</Text>
          {history.isPending ? <ActivityIndicator color={p.accent} /> : null}
          {history.data && history.data.length === 0 ? <Text style={[Type.small, { color: p.muted }]}>No plan changes yet.</Text> : null}
          {(history.data ?? []).map((row, i) => (
            <View key={`${row.created_at}-${i}`} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={[Type.body, { color: p.text }]}>{EVENT_TEXT[row.event] ?? row.event}</Text>
                <Text style={[Type.small, { color: p.muted }]}>{when(row.created_at)}</Text>
              </View>
              <Text style={[Type.small, { color: p.text }]}>{PLAN_NAME[row.plan]}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { paddingHorizontal: 22 },
  body: { paddingHorizontal: 22, paddingTop: 8, gap: 22 },
  block: { gap: 12, borderTopWidth: Rule, paddingTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, borderBottomWidth: Rule, paddingVertical: 8 },
  rowText: { flex: 1, gap: 2 },
});
