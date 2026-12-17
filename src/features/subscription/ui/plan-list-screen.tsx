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
  const back = () => goBackOr(router, '/(app)/(tabs)/dashboard' as Href);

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

        <Text style={[Type.small, { color: p.muted }]}>You are on the {current.data?.plan_label ?? 'Free'} plan.</Text>

        {plans.isPending ? <ActivityIndicator color={p.accent} style={{ marginTop: 16 }} /> : null}
        {plans.isError ? <Text style={[styles.note, { color: p.muted }]}>Could not load the plans. Try again in a moment.</Text> : null}

        {(plans.data ?? []).map((card) => {
          const isCurrent = card.key === current.plan;
          return (
            <Pressable
              key={card.key}
              accessibilityRole="button"
              accessibilityLabel={`${card.label} plan. ${PLAN_COPY[card.key as Plan].tagline}`}
              onPress={() => router.push(`/(app)/subscription/${card.key}` as Href)}
              style={({ pressed }) => [styles.card, { backgroundColor: p.card, borderColor: isCurrent ? p.accent : p.border, borderWidth: isCurrent ? 1.5 : 1 }, pressed && { opacity: 0.85 }]}>
              <View style={styles.cardHead}>
                <Text style={[Type.bodyStrong, { color: p.text }]}>{card.label}</Text>
                {isCurrent ? (
                  <View style={[styles.tag, { backgroundColor: p.accentSoft }]}>
                    <Text style={[styles.tagText, { color: p.accent }]}>Your plan</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[Type.small, { color: p.muted }]}>{PLAN_COPY[card.key as Plan].tagline}</Text>
              <Text style={[styles.limits, { color: p.text }]}>
                {card.limits.reports} lab report uploads · {card.limits.fridge_scan} fridge scans
              </Text>
              <View style={styles.cardFoot}>
                <Text style={[Type.small, { color: p.muted }]}>{card.features.length} features</Text>
                <Ionicons name="chevron-forward" size={18} color={p.muted} />
              </View>
            </Pressable>
          );
        })}

        {usage.data ? (
          <View style={[styles.usage, { borderColor: p.border }]}>
            <Text style={[Type.bodyStrong, { color: p.text }]}>Your usage this plan</Text>
            <UsageBar label="Lab report uploads" counter={usage.data.usage.reports} />
            <UsageBar label="Fridge scans" counter={usage.data.usage.fridge_scan} />
            <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/subscription/usage' as Href)} style={styles.link} hitSlop={8}>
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
  body: { paddingHorizontal: 22, paddingTop: 8, gap: 14 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
  noticeText: { flex: 1, fontSize: 14, fontWeight: '600' },
  note: { fontSize: 14 },
  card: { borderRadius: 18, padding: 18, gap: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tag: { paddingHorizontal: 10, height: 24, borderRadius: 12, justifyContent: 'center' },
  tagText: { fontSize: 12, fontWeight: '700' },
  limits: { fontSize: 14, fontWeight: '600', marginTop: 4 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  usage: { borderTopWidth: Rule, borderBottomWidth: Rule, paddingVertical: 16, gap: 14, marginTop: 6 },
  link: { minHeight: 44, justifyContent: 'center' },
});
