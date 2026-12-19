import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Plan, usePlans, useSubscription, useUsage } from '@entities/subscription';
import { useScrollToTopOnFocus } from '@shared/lib';
import { ScreenHeader } from '@shared/ui';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Rule, Type, usePalette } from '@shared/ui/theme';

import { PLAN_COPY } from '../model/plan-copy';
import { UsageBar } from './usage-bar';

// The three plans, one card each. Tapping a card opens the plan screen for that plan. When a feature was opened that the plan does not include, a line
// at the top says which plan includes it.
export function PlanListScreen({ feature }: { feature?: string }) {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnFocus(scrollRef);
  const plans = usePlans();
  const current = useSubscription();
  const usage = useUsage();
  const back = () => (router.canGoBack() ? router.back() : goBackOr(router, '/(app)/(tabs)/dashboard' as Href));

  // The lowest plan that includes the feature that was opened.
  const needed = feature ? plans.data?.find((card) => card.features.some((f) => f.key === feature)) : undefined;

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <ScreenHeader style={styles.bar} onBack={back} title="Plans" />
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        {feature && needed ? (
          <View style={[styles.notice, { backgroundColor: p.accentSoft }]}>
            <Ionicons name="lock-closed" size={18} color={p.accent} />
            <Text style={[styles.noticeText, { color: p.text }]}>
              {needed.features.find((f) => f.key === feature)?.label ?? 'This'} is part of the {needed.label} plan.
            </Text>
          </View>
        ) : null}

        <View style={[styles.currentBanner, { backgroundColor: p.surface, borderColor: p.border }]}>
          <Ionicons name="diamond-outline" size={18} color={p.accent} />
          <Text style={[Type.small, { color: p.muted, flex: 1 }]}>
            Current plan: <Text style={{ color: p.textStrong, fontWeight: '700' }}>{current.data?.plan_label ?? 'Free'}</Text>
          </Text>
        </View>

        {plans.isPending ? <ActivityIndicator color={p.accent} style={{ marginTop: 16 }} /> : null}
        {plans.isError ? <Text style={[styles.note, { color: p.muted }]}>Could not load the plans. Try again in a moment.</Text> : null}

        {(plans.data ?? []).map((card) => {
          const planKey = card.key as Plan;
          const copy = PLAN_COPY[planKey];
          const isCurrent = card.key === current.plan;
          // Only the Free card can be opened; Plus and Pro are shown greyed out and cannot be tapped.
          const locked = card.key !== 'free';
          const isPaid = planKey !== 'free';
          return (
            <Pressable
              key={card.key}
              accessibilityRole="button"
              accessibilityLabel={`${card.label} plan. ${copy.tagline}`}
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              onPress={() => router.push(`/(app)/settings/subscription/${card.key}` as Href)}
              style={[
                styles.card,
                { backgroundColor: p.card, borderColor: isCurrent ? p.accent : p.border, borderWidth: isCurrent ? 1.5 : 1, opacity: locked ? 0.55 : 1 },
              ]}>
              <View style={[styles.cardHero, { backgroundColor: isPaid ? p.accentSoft : p.surface, borderBottomColor: p.border }]}>
                <View style={styles.cardHead}>
                  <View style={styles.cardTitleGroup}>
                    <Text style={[styles.planName, { color: p.textStrong }]}>{card.label}</Text>
                    <Text style={[styles.audienceText, { color: p.muted }]}>{copy.audience}</Text>
                  </View>
                  {isCurrent ? (
                    <View style={[styles.tag, { backgroundColor: p.accent }]}>
                      <Text style={[styles.tagText, { color: p.onAccent }]}>Your plan</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.tagline, { color: p.accent }]}>{copy.tagline}</Text>
              </View>

              <View style={styles.cardBody}>
                <View style={styles.limitsRow}>
                  <View style={[styles.limitPill, locked && styles.limitPillOff, { backgroundColor: p.surface, borderColor: p.border }]}>
                    <Ionicons name="document-text-outline" size={14} color={locked ? p.muted : p.accent} />
                    <Text style={[styles.limitPillText, { color: locked ? p.muted : p.textStrong }]}>{card.limits.reports} report uploads</Text>
                  </View>
                  <View style={[styles.limitPill, locked && styles.limitPillOff, { backgroundColor: p.surface, borderColor: p.border }]}>
                    <Ionicons name="scan-outline" size={14} color={locked ? p.muted : p.accent} />
                    <Text style={[styles.limitPillText, { color: locked ? p.muted : p.textStrong }]}>{card.limits.fridge_scan} fridge scans</Text>
                  </View>
                  {card.limits.meal_scan !== undefined ? <View style={[styles.limitPill, locked && styles.limitPillOff, { backgroundColor: p.surface, borderColor: p.border }]}>
                    <Ionicons name="restaurant-outline" size={14} color={locked ? p.muted : p.accent} />
                    <Text style={[styles.limitPillText, { color: locked ? p.muted : p.textStrong }]}>{card.limits.meal_scan} meal scans</Text>
                  </View> : null}
                </View>

                <View style={[styles.cardFoot, { borderTopColor: p.border }]}>
                  <Text style={[styles.footAction, { color: locked ? p.muted : p.accent }]}>
                    {card.features.length} features · {isCurrent ? 'Manage plan' : 'View details'}
                  </Text>
                  <Ionicons name="chevron-forward" size={17} color={locked ? p.muted : p.accent} />
                </View>
              </View>
            </Pressable>
          );
        })}

        {usage.data ? (
          <View style={[styles.usage, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[Type.bodyStrong, { color: p.textStrong }]}>Your usage this plan</Text>
            <UsageBar label="Lab report uploads" counter={usage.data.usage.reports} />
            <UsageBar label="Fridge scans" counter={usage.data.usage.fridge_scan} />
            {usage.data.usage.meal_scan ? <UsageBar label="Meal scans" counter={usage.data.usage.meal_scan} /> : null}
            <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/settings/subscription/usage' as Href)} style={styles.link} hitSlop={8}>
              <Text style={[Type.bodyStrong, { color: p.accent }]}>See the usage log</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { paddingHorizontal: 22 },
  body: { paddingHorizontal: 22, paddingTop: 8, gap: 16 },
  currentBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
  noticeText: { flex: 1, fontSize: 14, fontWeight: '600' },
  note: { fontSize: 14 },
  card: { borderRadius: 22, overflow: 'hidden' },
  cardHero: { padding: 16, gap: 4, borderBottomWidth: Rule },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  cardTitleGroup: { flex: 1, gap: 2 },
  planName: { fontSize: 19, fontWeight: '800' },
  audienceText: { fontSize: 12, fontWeight: '600' },
  tag: { paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center' },
  tagText: { fontSize: 12, fontWeight: '700' },
  tagline: { fontSize: 14.5, fontWeight: '700', marginTop: 2 },
  cardBody: { padding: 16, gap: 12 },
  limitsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  limitPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  limitPillText: { fontSize: 12.5, fontWeight: '600' },
  limitPillOff: { opacity: 0.5 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: Rule },
  footAction: { fontSize: 14, fontWeight: '700' },
  usage: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 14 },
  link: { minHeight: 44, justifyContent: 'center' },
});
