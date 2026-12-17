import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PLAN_ORDER, type Plan, usePlans, useSetTestPlan, useSubscription } from '@entities/subscription';
import { ScreenHeader } from '@shared/ui';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Rule, Type, usePalette } from '@shared/ui/theme';

import { usePlayBilling } from '../model/use-play-billing';
import { PLAN_COPY } from '../model/plan-copy';

// One screen for every plan. Only the words, the features and the buttons change with the plan: the features come from the server, the words from PLAN_COPY.
// Each plan lists what it adds to the one below it, so Plus says "Everything in Free, plus" and Pro says "Everything in Plus, plus".
export function PlanDetailScreen({ plan }: { plan: Plan }) {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const current = useSubscription();
  const plans = usePlans();
  const { activate, cancel } = useSetTestPlan();
  const card = plans.data?.find((c) => c.key === plan);
  const index = PLAN_ORDER.indexOf(plan);
  const below = index > 0 ? plans.data?.find((c) => c.key === PLAN_ORDER[index - 1]) : undefined;
  const added = card && below ? card.features.filter((f) => !below.features.some((b) => b.key === f.key)) : (card?.features ?? []);
  const data = current.data;
  const onThisPlan = current.plan === plan;
  const busy = activate.isPending || cancel.isPending;
  const google = data?.billing?.google_play ?? null;
  // The store sells Pro only. Plus is bought through the server's test buttons until its store product is set up.
  const billing = usePlayBilling({ productId: plan === 'pro' ? (google?.products[0] ?? null) : null, accountId: google?.account_id ?? null });
  // Back, on screen or with the Android back button, returns to the plan list, which then goes back to the profile tab.
  const back = () => goBackOr(router, '/(app)/subscription?return=settings' as Href);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const until = data?.current_period_end ? new Date(data.current_period_end).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  const copy = PLAN_COPY[plan];
  const label = card?.label ?? plan;

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <ScreenHeader style={styles.bar} onBack={back} title={label} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: plan === 'free' ? p.card : p.accent, borderColor: plan === 'free' ? p.border : p.accent }]}>
          <View style={styles.heroTopRow}>
            <View style={[styles.audiencePill, { backgroundColor: plan === 'free' ? p.accentSoft : 'rgba(0,0,0,0.14)' }]}>
              <Text style={[styles.audienceText, { color: plan === 'free' ? p.accent : p.onAccent }]}>{copy.audience}</Text>
            </View>
            {onThisPlan ? (
              <View style={[styles.audiencePill, { backgroundColor: plan === 'free' ? p.accent : 'rgba(255,255,255,0.22)' }]}>
                <Text style={[styles.audienceText, { color: plan === 'free' ? p.onAccent : p.onAccent }]}>Current</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.heroTitle, { color: plan === 'free' ? p.textStrong : p.onAccent }]}>{copy.tagline}</Text>
          <Text style={[styles.heroSummary, { color: plan === 'free' ? p.muted : p.onAccent }]}>{copy.summary}</Text>
        </View>

        {card ? (
          <View style={[styles.sectionCard, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[Type.bodyStrong, { color: p.textStrong }]}>Limits on {label}</Text>
            <View style={styles.limitsGrid}>
              <View style={[styles.limitTile, { backgroundColor: p.surface, borderColor: p.border }]}>
                <Text style={[styles.limitNum, { color: p.accent }]}>{card.limits.reports}</Text>
                <Text style={[Type.small, { color: p.muted }]}>Lab report uploads</Text>
              </View>
              <View style={[styles.limitTile, { backgroundColor: p.surface, borderColor: p.border }]}>
                <Text style={[styles.limitNum, { color: p.accent }]}>{card.limits.fridge_scan}</Text>
                <Text style={[Type.small, { color: p.muted }]}>Fridge scans</Text>
              </View>
              {card.limits.meal_scan !== undefined ? (
                <View style={[styles.limitTile, { backgroundColor: p.surface, borderColor: p.border }]}>
                  <Text style={[styles.limitNum, { color: p.accent }]}>{card.limits.meal_scan}</Text>
                  <Text style={[Type.small, { color: p.muted }]}>Meal scans</Text>
                </View>
              ) : null}
            </View>
            <Text style={[Type.small, { color: p.muted }]}>A failed upload or scan does not use a credit.</Text>
          </View>
        ) : null}

        {card ? (
          <View style={[styles.sectionCard, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[Type.bodyStrong, { color: p.textStrong }]}>{below ? `Everything in ${below.label}, plus` : 'Included'}</Text>
            <View style={styles.featureList}>
              {added.map((f) => (
                <View key={f.key} style={styles.line}>
                  <Ionicons name="checkmark-circle" size={19} color={p.accent} />
                  <Text style={[styles.lineText, { color: p.text }]}>{f.label}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {plans.isPending ? <ActivityIndicator color={p.accent} style={{ marginTop: 8 }} /> : null}
        {plans.isError ? <Text style={[Type.small, { color: p.muted }]}>Could not load this plan. Try again in a moment.</Text> : null}

        <View style={[styles.status, { borderColor: p.border }]}>
          {onThisPlan ? (
            <Text style={[Type.bodyStrong, { color: p.accent }]}>
              You are on this plan{plan !== 'free' && until ? `, until ${until}` : ''}.
            </Text>
          ) : (
            <Text style={[Type.small, { color: p.muted }]}>You are on the {data?.plan_label ?? 'Free'} plan.</Text>
          )}
        </View>

        {/* Buying: the test buttons where the server has test mode on; Pro through Google Play where billing is set up; otherwise a plain note. */}
        {onThisPlan && plan !== 'free' ? (
          <>
            {data?.provider === 'google_play' && data.billing?.manage_url ? (
              <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(data.billing?.manage_url as string)} style={[styles.secondary, { borderColor: p.border }]}>
                <Text style={[styles.secondaryText, { color: p.text }]}>Manage in Google Play</Text>
              </Pressable>
            ) : null}
            {data?.test_mode && data.provider === 'test' ? (
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => cancel.mutate()} style={[styles.secondary, { borderColor: p.border }]}>
                {cancel.isPending ? <ActivityIndicator color={p.accent} /> : <Text style={[styles.secondaryText, { color: p.text }]}>Go back to Free (test)</Text>}
              </Pressable>
            ) : null}
          </>
        ) : null}

        {!onThisPlan && plan === 'free' && data?.test_mode && data.plan !== 'free' ? (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => cancel.mutate()} style={[styles.secondary, { borderColor: p.border }]}>
            {cancel.isPending ? <ActivityIndicator color={p.accent} /> : <Text style={[styles.secondaryText, { color: p.text }]}>Go back to Free (test)</Text>}
          </Pressable>
        ) : null}

        {!onThisPlan && plan !== 'free' ? (
          <>
            {data?.test_mode ? (
              <>
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => activate.mutate(plan)} style={[styles.primary, { backgroundColor: p.accent }, busy && { opacity: 0.6 }]}>
                  {activate.isPending ? <ActivityIndicator color={p.onAccent} /> : <Text style={[styles.primaryText, { color: p.onAccent }]}>Turn on {label} (test)</Text>}
                </Pressable>
                <Text style={[Type.small, { color: p.muted }]}>Test mode: no payment is taken. It lasts 30 days.</Text>
              </>
            ) : plan === 'pro' && billing.available && google ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  disabled={billing.busy || !billing.ready}
                  onPress={() => void billing.buy()}
                  style={[styles.primary, { backgroundColor: p.accent }, (billing.busy || !billing.ready) && { opacity: 0.6 }]}>
                  {billing.busy ? <ActivityIndicator color={p.onAccent} /> : <Text style={[styles.primaryText, { color: p.onAccent }]}>{billing.price ? `Subscribe to ${label} · ${billing.price}` : `Subscribe to ${label}`}</Text>}
                </Pressable>
                <Text style={[Type.small, { color: p.muted }]}>Paid through Google Play. It renews until you cancel it there.</Text>
                <Pressable accessibilityRole="button" disabled={billing.busy} onPress={() => void billing.restore()} hitSlop={8} style={styles.link}>
                  <Text style={[Type.bodyStrong, { color: p.accent }]}>Restore my purchase</Text>
                </Pressable>
              </>
            ) : (
              <Text style={[Type.small, { color: p.muted }]}>{label} is not open for purchase yet. You will see the price here when it is.</Text>
            )}
            {billing.message ? <Text style={[Type.small, { color: p.red }]}>{billing.message}</Text> : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { paddingHorizontal: 22 },
  body: { paddingHorizontal: 22, paddingTop: 8, gap: 16 },
  hero: { borderRadius: 22, padding: 20, gap: 10, borderWidth: 1 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  audiencePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  audienceText: { fontSize: 12, fontWeight: '700' },
  heroTitle: { fontSize: 23, lineHeight: 29, fontWeight: '800' },
  heroSummary: { fontSize: 14.5, lineHeight: 21, opacity: 0.92 },
  sectionCard: { borderRadius: 18, padding: 16, gap: 12, borderWidth: 1 },
  limitsGrid: { flexDirection: 'row', gap: 10 },
  limitTile: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 12, gap: 2 },
  limitNum: { fontSize: 22, fontWeight: '800' },
  featureList: { gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  lineText: { flex: 1, fontSize: 14.5, lineHeight: 20 },
  status: { borderTopWidth: Rule, paddingTop: 14 },
  primary: { minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryText: { fontSize: 16, fontWeight: '800' },
  secondary: { minHeight: 48, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '700' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
