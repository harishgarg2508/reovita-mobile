import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Animated, Dimensions, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tapSelection, USE_NATIVE_DRIVER, useScrollToTopOnFocus } from '@shared/lib';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { usePalette } from '@shared/ui/theme';
import { SOCIAL_RULE, SOCIAL_SPACE, SOCIAL_TOPICS, SOCIAL_TYPE, useJourneys, useSocialPods, useSocialQuests, useTodayCheckIns } from '@entities/social';

import { useMoveAccess } from '../model/use-move';
import { useToggleCheckIn } from '../model/use-social-actions';
import { HelpSheet, type HelpKey } from './feature-help';
import { MoveJoinPanel } from './move-join-panel';
// Room under the list for the bottom tabs.
const SOCIAL_DOCK_SPACE = 96;
import { useAskForStepPermission } from '../model/use-step-tracking';

const HABIT_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  sleep: 'moon-outline',
  daily_steps: 'footsteps-outline',
  nutrition: 'nutrition-outline',
  hydration: 'water-outline',
  mindfulness: 'leaf-outline',
  strength: 'barbell-outline',
  yoga: 'body-outline',
  recovery: 'heart-circle-outline',
};

// What each habit means, in everyday words, so anyone knows what to tap. You tap a habit when you did it today.
const HABIT_HINTS: Record<string, string> = {
  sleep: "You had a restful night's sleep.",
  daily_steps: "You walked or moved around during the day.",
  nutrition: "You ate meals you felt good about.",
  hydration: "You drank water through the day.",
  mindfulness: "You took a few quiet minutes to calm your mind.",
  strength: "You did strength exercises, such as push-ups or squats.",
  yoga: "You did some yoga or gentle stretching.",
  recovery: "You gave your body a proper rest today.",
};

// The Move tab, in the editorial system (see social-system.ts). One large heading, then today: the streak as a big figure, the habits as a row of marks, and
// the one action, Check in. Under it the steps card, and a plain list of the three things you do over time: Journeys, Pods and Quests, each with one line
// of where you stand. The list is rows on thin rules, not boxes.
export function MoveScreen() {
  useAskForStepPermission();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnFocus(scrollRef);
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useMoveAccess();
  const today = useTodayCheckIns(me.joined);
  const checkIn = useToggleCheckIn();
  const journeys = useJourneys(me.joined);
  const pods = useSocialPods(me.joined);
  const quests = useSocialQuests(me.joined);
  const [habitsOpen, setHabitsOpen] = useState(false);
  const [help, setHelp] = useState<HelpKey | null>(null);

  const streak = today.data?.streak ?? 0;
  const completed = today.data?.habits ?? [];
  const running = (journeys.data ?? []).filter((j) => j.status === 'active');
  const best = running.reduce((top, j) => Math.max(top, j.my_percent), 0);
  const podStreak = (pods.data ?? []).reduce((top, pod) => Math.max(top, pod.streak_weeks), 0);

  const rows: { title: string; line: string; href: string }[] = [
    {
      title: 'Journeys',
      line: running.length > 0 ? `${running.length} on the road, your best is ${Math.round(best)}% along` : 'Walk a route with friends on a 3D map',
      href: '/move/journeys',
    },
    {
      title: 'Pods',
      line: (pods.data?.length ?? 0) > 0 ? `${pods.data?.length} ${pods.data?.length === 1 ? 'pod' : 'pods'}, best streak ${podStreak} ${podStreak === 1 ? 'week' : 'weeks'}` : 'A small private group with a weekly target',
      href: '/move/pods',
    },
    {
      title: 'Quests and leaderboard',
      line: quests.data ? `${quests.data.completed_count} done this month, ${quests.data.days_left} days left` : 'Monthly goals and your friends ranked',
      href: '/move/quests',
    },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 6 }]}>
      <View style={[styles.bar, { paddingHorizontal: SOCIAL_SPACE.edge }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10}
          onPress={() => goBackOr(router, '/dashboard')} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={20} color={p.text} />
        </Pressable>
      </View>

      {me.needsJoin && me.data ? (
        <View style={styles.gutter}>
          <MoveJoinPanel me={me.data} />
        </View>
      ) : (
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + SOCIAL_DOCK_SPACE + 16 }]} showsVerticalScrollIndicator={false}>
          <View style={styles.heading}>
            <Text style={[SOCIAL_TYPE.display, { color: p.text }]}>Move</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="How Move works" onPress={() => setHelp('move')} hitSlop={10} style={styles.info}>
              <Ionicons name="information-circle-outline" size={20} color={p.muted} />
            </Pressable>
          </View>

          {/* Today: soft-tinted streak summary card + check-in button */}
          <View style={styles.todayWrap}>
            <View style={[styles.streakCard, { backgroundColor: p.accentSoft }]}>
              <View style={styles.figureRow}>
                <Ionicons name="flame" size={24} color={streak > 0 ? '#E8762B' : p.accent} />
                <Text style={[SOCIAL_TYPE.figure, { color: p.text }]}>{streak}</Text>
                <Text style={[SOCIAL_TYPE.body, { color: p.muted }]}>day streak</Text>
              </View>
              <Text style={[styles.habitsCount, { color: p.text }]}>
                {completed.length} of {SOCIAL_TOPICS.length} habits checked in today
              </Text>
              <Text style={[SOCIAL_TYPE.small, { color: p.muted }]}>Your streak counts calendar days, India time. Check in before midnight to keep it.</Text>
              <View style={styles.marks}>
                {SOCIAL_TOPICS.map((t) => (
                  <View key={t.value} style={[styles.mark, { backgroundColor: completed.includes(t.value) ? p.accent : p.border }]} />
                ))}
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Check in to your habits"
              onPress={() => {
                tapSelection();
                setHabitsOpen(true);
              }}
              style={({ pressed }) => [styles.primary, { backgroundColor: p.accent }, pressed && { opacity: 0.88 }]}>
              <Text style={[SOCIAL_TYPE.bodyStrong, { color: p.onAccent }]}>Check in today</Text>
            </Pressable>
          </View>


          {/* The three things you do over time: plain rows on thin rules */}
          <View style={[styles.list, { borderTopColor: p.border }]}>
            {rows.map((row) => (
              <Pressable key={row.title} accessibilityRole="button" onPress={() => router.push(row.href as never)} style={[styles.row, { borderBottomColor: p.border }]}>
                <View style={styles.rowText}>
                  <Text style={[SOCIAL_TYPE.title, { color: p.text }]}>{row.title}</Text>
                  <Text numberOfLines={2} style={[SOCIAL_TYPE.small, { color: p.muted }]}>{row.line}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={p.muted} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}

      <HelpSheet topic={help} onClose={() => setHelp(null)} />

      {/* The habits in a drawer. Tap a habit to check in, tap it again to take it back. */}
      <BottomSheet visible={habitsOpen} onClose={() => setHabitsOpen(false)}>
        <ScrollView style={{ maxHeight: Dimensions.get('window').height * 0.7 }} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <View style={styles.drawerHead}>
          <Text style={[SOCIAL_TYPE.title, { color: p.text, flex: 1 }]}>Check in to today&apos;s habits</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close check-in" hitSlop={10} onPress={() => setHabitsOpen(false)} style={[styles.drawerClose, { backgroundColor: p.card, borderColor: p.border }]}>
            <Ionicons name="close" size={20} color={p.text} />
          </Pressable>
        </View>
        <Text style={[SOCIAL_TYPE.small, { color: p.muted }]}>
          {completed.length} of {SOCIAL_TOPICS.length} done so far. Tap each habit you did today. Tap it again to undo.
        </Text>
        <View style={[styles.habitList, { borderTopColor: p.border }]}>
          {SOCIAL_TOPICS.map((t) => (
            <HabitRow
              key={t.value}
              label={t.label}
              icon={HABIT_ICONS[t.value] ?? 'checkmark-circle-outline'}
              hint={HABIT_HINTS[t.value] ?? ''}
              done={completed.includes(t.value)}
              saving={checkIn.isPending && checkIn.variables?.habit === t.value}
              disabled={checkIn.isPending || today.isPending}
              onPress={() => {
                tapSelection();
                checkIn.mutate({ habit: t.value, on: !completed.includes(t.value) });
              }}
            />
          ))}
        </View>
        </ScrollView>
      </BottomSheet>

    </View>
  );
}

// One habit in the check-in drawer, as a row: its icon, its name, whether it is done today, and a check box on the right. A tap presses the row
// and lets it spring back; while it is saving the box shows a spinner; when it becomes checked the tick pops in.
function HabitRow({ label, hint, icon, done, saving, disabled, onPress }: { label: string; hint: string; icon: keyof typeof Ionicons.glyphMap; done: boolean; saving: boolean; disabled: boolean; onPress: () => void }) {
  const p = usePalette();
  const [press] = useState(() => new Animated.Value(1));
  const [pop] = useState(() => new Animated.Value(1));
  const wasDone = useRef(done);

  useEffect(() => {
    if (done && !wasDone.current) {
      pop.setValue(0.4);
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: USE_NATIVE_DRIVER }).start();
    }
    wasDone.current = done;
  }, [done, pop]);

  function pressed() {
    Animated.sequence([
      Animated.timing(press, { toValue: 0.98, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.spring(press, { toValue: 1, friction: 4, tension: 180, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
    onPress();
  }

  return (
    <Animated.View style={{ transform: [{ scale: press }], opacity: disabled && !saving ? 0.6 : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saving ? `${label}, saving` : `${label}, ${done ? 'done today' : 'not done yet'}`}
        accessibilityState={{ checked: done, busy: saving, disabled }}
        disabled={disabled}
        onPress={pressed}
        style={[styles.habitRow, { borderBottomColor: p.border }]}>
        <View style={[styles.habitIcon, { backgroundColor: done ? p.accentSoft : p.card, borderColor: p.border }]}>
          <Ionicons name={icon} size={18} color={done ? p.accent : p.muted} />
        </View>
        <View style={styles.habitText}>
          <Text style={[SOCIAL_TYPE.bodyStrong, { color: p.text }]}>{label}</Text>
          {hint ? <Text style={[SOCIAL_TYPE.small, { color: p.muted }]}>{hint}</Text> : null}
          <Text style={[SOCIAL_TYPE.small, { color: done ? p.accent : p.muted, fontWeight: '600' }]}>{done ? 'Done today' : 'Not done yet'}</Text>
        </View>
        <View style={[styles.checkBox, { borderColor: done ? p.accent : p.border, backgroundColor: done ? p.accent : 'transparent' }]}>
          {saving ? (
            <ActivityIndicator size="small" color={done ? '#FFFFFF' : p.accent} />
          ) : (
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              {done ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
            </Animated.View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  habitSpinner: { width: 15, height: 15, transform: [{ scale: 0.7 }] },
  info: { padding: 2 },
  screen: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 },
  backBtn: { width: 28, height: 32, alignItems: 'flex-start', justifyContent: 'center' },
  gutter: { flex: 1, paddingHorizontal: SOCIAL_SPACE.edge, paddingTop: SOCIAL_SPACE.inner },
  body: { paddingHorizontal: SOCIAL_SPACE.edge, gap: 16 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  todayWrap: { gap: 10 },
  streakCard: { borderRadius: 16, padding: 14, gap: 8 },
  habitsCount: { fontSize: 13, fontWeight: '700' },
  figureRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  marks: { flexDirection: 'row', gap: 4, marginTop: 2 },
  mark: { flex: 1, height: 4, borderRadius: 2 },
  primary: { height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  list: { borderTopWidth: SOCIAL_RULE },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: SOCIAL_RULE },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  drawerHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  drawerClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  habitList: { borderTopWidth: SOCIAL_RULE, marginTop: 12 },
  habitRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: SOCIAL_RULE },
  habitIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  habitText: { flex: 1, minWidth: 0, gap: 2 },
  checkBox: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
