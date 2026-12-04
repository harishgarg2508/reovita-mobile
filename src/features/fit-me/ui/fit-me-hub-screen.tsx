import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Type, usePalette, type Palette } from '@shared/ui/theme';

import { CREDITS, useFitnessCategories, useTimetableWeek, type FitnessGoal } from '../model/timetable-api';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { useJobStatus } from '@entities/job';
import { useNotifications } from '@entities/notification';
import { FitMeNotificationsSheet, fitnessNotifications } from './fit-me-notifications';
import { PlanSheet } from './plan-sheet';

// The icon and colour that go with each goal, so the four cards are easy to tell apart.
// The BMI band colours: green for the healthy range, blue for below it, red for above it.
const BAND_COLOR: Record<string, { ink: string; soft: string }> = {
  healthy: { ink: '#16A34A', soft: '#DCFCE7' },
  under: { ink: '#2563EB', soft: '#DBEAFE' },
  over: { ink: '#DC2626', soft: '#FEE2E2' },
  obese: { ink: '#DC2626', soft: '#FEE2E2' },
};
const GOAL_ICON: Record<FitnessGoal, { name: keyof typeof Ionicons.glyphMap; tint: string }> = {
  general_fitness: { name: 'fitness-outline', tint: '#16A34A' },
  mobility: { name: 'body-outline', tint: '#2563EB' },
  gentle_conditioning: { name: 'walk-outline', tint: '#DB2777' },
  strength: { name: 'barbell-outline', tint: '#DC2626' },
};

// Fit me: the first screen. The person sees their BMI band, then chooses a goal. The next screen asks the days and session length.
// Nothing is built here.
export function FitMeHubScreen() {
  const p = usePalette();
  const styles = makeStyles(p);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const week = useTimetableWeek();
  const categories = useFitnessCategories(true);
  const back = () => goBackOr(router, '/(app)/(tabs)/dashboard' as Href);
  const hasPlan = week.data?.goal !== null && week.data?.goal !== undefined;
  const noHeight = week.data !== undefined && week.data.bmi === null;
  const [goal, setGoal] = useState<FitnessGoal | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const notes = useNotifications();
  // The build started from the sheet. It is followed here, so the message stays after the sheet closes.
  const [jobId, setJobId] = useState<string | undefined>();
  const job = useJobStatus(jobId);
  const building = jobId !== undefined && job.data?.status !== 'done' && job.data?.status !== 'failed' && !job.isError;
  const buildFailed = jobId !== undefined && (job.data?.status === 'failed' || job.isError);
  useEffect(() => {
    if (job.data?.status === 'done') void week.refetch();
  }, [job.data?.status, week]);
  const suggested = categories.data?.categories.find((c) => c.suggested);
  const loading = week.isPending || categories.isPending;

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={styles.round}>
          <Ionicons name="chevron-back" size={20} color={p.text} />
        </Pressable>
        <Text style={[Type.heading, { color: p.textStrong, fontFamily: 'Poppins_700Bold' }]}>Fit me</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Fit me notifications" hitSlop={8} onPress={() => setNotesOpen(true)} style={styles.round}>
          <Ionicons name="notifications-outline" size={20} color={p.text} />
          {fitnessNotifications(notes.data?.pages.flatMap((page) => page.items) ?? []).some((item) => item.read_at === null) ? <View style={styles.bellDot} /> : null}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator color={'#F54B64'} style={styles.loader} /> : null}

        {buildFailed ? (
          <View style={[styles.banner, { backgroundColor: p.card, borderColor: '#B42318' }]}>
            <View style={styles.flex}>
              <Text style={[Type.bodyStrong, { color: '#B42318' }]}>The timetable could not be built</Text>
              <Text style={[Type.small, { color: p.muted }]}>Try again from one of the goals.</Text>
            </View>
          </View>
        ) : null}

        {!loading && noHeight ? (
          <View style={styles.card}>
            <Text style={[Type.bodyStrong, { color: p.textStrong }]}>Add your height and weight</Text>
            <Text style={[Type.small, { color: p.muted }]}>A timetable is built from your BMI, which needs the height and weight in your profile.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/onboarding/step-1')} style={styles.primary}>
              <Text style={[Type.label, { color: '#FFFFFF' }]}>Add height and weight</Text>
            </Pressable>
          </View>
        ) : null}

        {!loading && !noHeight && week.data ? (
          <View style={styles.summary}>
            <Text style={[Type.small, { color: p.muted }]}>Your BMI</Text>
            <View style={styles.summaryRow}>
              <Text style={[Type.heading, { color: p.textStrong }]}>{week.data.bmi?.toFixed(1)}</Text>
              <View style={[styles.bandPill, { backgroundColor: BAND_COLOR[week.data.band ?? 'healthy'].soft }]}>
                <Text style={[Type.small, { color: BAND_COLOR[week.data.band ?? 'healthy'].ink, fontWeight: '700' }]}>{week.data.band_label}</Text>
              </View>
            </View>
            {suggested ? (
              <Text style={[Type.small, { color: p.muted }]}>
                Suggested for you: <Text style={{ color: p.textStrong, fontWeight: '700' }}>{suggested.label}</Text>
              </Text>
            ) : null}
          </View>
        ) : null}

        {!loading && week.data?.previous_week_ended && !hasPlan ? (
          <View style={[styles.card, { backgroundColor: '#FDE7EE', borderColor: '#F54B64' }]}>
            <Text style={[Type.bodyStrong, { color: '#1B1A1F' }]}>This week&apos;s timetable is not ready yet</Text>
            <Text style={[Type.small, { color: '#5B5470' }]}>Last week&apos;s timetable has ended. Create a new one for this week.</Text>
          </View>
        ) : null}

        {!loading && (hasPlan || building) ? (
          <Pressable accessibilityRole="button" disabled={building} onPress={() => router.push('/(app)/fit-me/week' as Href)} style={[styles.planLink, building ? styles.planLinkBusy : null]}>
            <View style={styles.iconCircle}>
              {building ? <ActivityIndicator color={'#16A34A'} /> : <Ionicons name="calendar-outline" size={22} color={'#16A34A'} />}
            </View>
            <View style={styles.flex}>
              <Text style={[Type.bodyStrong, { color: p.textStrong }]}>{building ? 'Making your timetable' : 'View my timetable'}</Text>
              <Text style={[Type.small, { color: p.muted }]}>{building ? 'This can take a few minutes' : 'Open the week you already have'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={p.muted} />
          </Pressable>
        ) : null}

        {!loading && !noHeight && categories.data ? (
          <>
            <Text style={[Type.heading, { color: p.textStrong, marginTop: 8 }]}>
              {hasPlan ? 'Make a new timetable' : 'Choose a goal'}
            </Text>
            <Text style={[Type.small, { color: p.muted }]}>Pick one. Next you choose how many days a week and how long each session is.</Text>

            {categories.data.categories.map((c) => {
              const icon = GOAL_ICON[c.key];
              return (
                <Pressable
                  key={c.key}
                  accessibilityRole="button"
                  accessibilityLabel={c.label}
                  onPress={() => setGoal(c.key)}
                  style={styles.goalCard}>
                  <View style={[styles.goalIcon, { backgroundColor: `${icon.tint}1A` }]}>
                    <Ionicons name={icon.name} size={24} color={icon.tint} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[Type.bodyStrong, { color: p.textStrong }]}>{c.label}</Text>
                    <Text style={[Type.small, { color: p.muted }]}>{c.description}</Text>
                    {c.suggested ? (
                      <View style={styles.suggestedPill}>
                        <Text style={[Type.small, { color: '#F54B64', fontWeight: '700' }]}>Suggested for you</Text>
                      </View>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={p.muted} />
                </Pressable>
              );
            })}
          </>
        ) : null}

        <View style={styles.footer}>
          <Text style={[Type.small, { color: p.muted, textAlign: 'center' }]}>
            This is general information, not a personal plan or medical advice.
          </Text>
          {CREDITS.map((line) => (
            <Text key={line} style={[Type.small, { color: p.muted, textAlign: 'center' }]}>
              {line}
            </Text>
          ))}
        </View>
      </ScrollView>
      <FitMeNotificationsSheet visible={notesOpen} onClose={() => setNotesOpen(false)} />
      <BottomSheet visible={goal !== null} onClose={() => setGoal(null)}>
        {goal ? <PlanSheet goal={goal} busy={building} onStarted={(id) => { setJobId(id); setGoal(null); }} /> : null}
      </BottomSheet>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: p.bg },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
    round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card, borderWidth: 1, borderColor: p.border },
    spacer: { width: 44, height: 44 },
    bellDot: { position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: '#F54B64' },
    body: { paddingHorizontal: 16, paddingTop: 4, gap: 14 },
    loader: { marginVertical: 32 },
    flex: { flex: 1, gap: 4 },
    card: { padding: 16, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: p.border, gap: 8 },
    primary: { height: 46, borderRadius: 23, backgroundColor: '#F54B64', alignItems: 'center', justifyContent: 'center', marginTop: 6 },
    banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1 },
    progressCard: { padding: 16, borderRadius: 18, borderWidth: 1, gap: 12 },
    progressTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    progressIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    progressActions: { alignItems: 'flex-end' },
    summary: { padding: 16, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: p.border, gap: 6 },
    summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    bandPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: '#FDE7EE' },
    planLinkBusy: { opacity: 0.5, backgroundColor: p.card, borderColor: p.border },
    planLink: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#16A34A' },
    iconCircle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card },
    goalCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: p.border },
    goalIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    suggestedPill: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '#FDE7EE' },
    footer: { gap: 4, marginTop: 10 },
  });
}
