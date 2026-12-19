import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { useResolvedScheme } from '@shared/ui/theme/theme-context';

import { useTimetablePlans } from '../model/timetable-api';
import { FIT_ME_SPACE, FIT_ME_TOKENS } from './fit-me.tokens';

// Every timetable the person made. Tap one to see its days and what was logged.
export function FitMePlansScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useResolvedScheme();
  const t = FIT_ME_TOKENS[scheme];
  const [page, setPage] = useState(1);
  const plans = useTimetablePlans(page);
  const totalPages = plans.data?.total_pages ?? 1;
  const back = () => goBackOr(router, '/(app)/fit-me' as Href);

  return (
    <View style={[styles.root, { backgroundColor: t.canvasMid, paddingTop: insets.top + FIT_ME_SPACE.sm }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={styles.roundBtn}>
          <Ionicons name="chevron-back" size={20} color={t.ink} />
        </Pressable>
        <Text style={[styles.title, { color: t.ink }]}>My timetables</Text>
        <View style={styles.roundBtn} />
      </View>

      {plans.isPending ? (
        <ActivityIndicator style={styles.loader} color={t.accent} />
      ) : plans.isError ? (
        <Text style={[styles.note, { color: t.inkMuted }]}>Your timetables could not be loaded. Check your connection and try again.</Text>
      ) : (plans.data?.plans.length ?? 0) === 0 ? (
        <Text style={[styles.note, { color: t.inkMuted }]}>You have not made a timetable yet.</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {plans.data?.plans.map((plan) => (
            <Pressable
              key={plan.id}
              accessibilityRole="button"
              accessibilityLabel={`Open the timetable from ${formatDate(plan.created_at)}`}
              onPress={() => router.push(`/(app)/fit-me/plan/${plan.id}` as Href)}
              style={({ pressed }) => [styles.card, { backgroundColor: t.surfaceCard, borderColor: t.borderSoft, opacity: pressed ? 0.85 : 1 }]}>
              <View style={styles.cardText}>
                <Text style={[styles.name, { color: t.ink }]}>{goalLabel(plan.goal)}</Text>
                <Text style={[styles.meta, { color: t.inkMuted }]}>
                  Made {formatDate(plan.created_at)}
                  {plan.ended_at ? `, ended ${formatDate(plan.ended_at)}` : ''}
                </Text>
              </View>
              <Text style={[styles.status, { color: plan.status === 'current' ? t.accent : t.inkMuted }]}>{plan.status === 'current' ? 'Current' : 'Ended'}</Text>
            </Pressable>
          ))}
          {totalPages > 1 ? (
            <View style={styles.pager}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous page"
                accessibilityState={{ disabled: page <= 1 }}
                disabled={page <= 1}
                onPress={() => setPage((current) => Math.max(1, current - 1))}
                style={({ pressed }) => [styles.pageBtn, { borderColor: t.borderSoft, opacity: page <= 1 ? 0.4 : pressed ? 0.85 : 1 }]}>
                <Text style={[styles.pageBtnText, { color: t.ink }]}>Previous</Text>
              </Pressable>
              <Text style={[styles.meta, { color: t.inkMuted }]}>
                Page {page} of {totalPages}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next page"
                accessibilityState={{ disabled: page >= totalPages }}
                disabled={page >= totalPages}
                onPress={() => setPage((current) => Math.min(totalPages, current + 1))}
                style={({ pressed }) => [styles.pageBtn, { borderColor: t.borderSoft, opacity: page >= totalPages ? 0.4 : pressed ? 0.85 : 1 }]}>
                <Text style={[styles.pageBtnText, { color: t.ink }]}>Next</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function goalLabel(goal: string): string {
  const words = goal.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: FIT_ME_SPACE.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: FIT_ME_SPACE.md },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  loader: { marginTop: 40 },
  note: { fontSize: 14, marginTop: 24, textAlign: 'center' },
  list: { gap: 12, paddingBottom: 40 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardText: { flex: 1, gap: 4 },
  name: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13 },
  status: { fontSize: 13, fontWeight: '600' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  pageBtn: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pageBtnText: { fontSize: 14, fontWeight: '600' },
});
