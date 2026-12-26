import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useProfile } from '@entities/unified-profile';
import { tapSelection } from '@shared/lib';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { Font, Rule, usePalette } from '@shared/ui/theme';

// A bottom drawer on Fit me: the workout suggestions from the health profile, with a button to update them from the newest report.
export function WorkoutGuidanceDrawer({ onCreate }: { onCreate: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const [open, setOpen] = useState(false);
  const guidance = profile.data?.guidance;
  // Shown only when the report has given some workout advice.
  const hasAdvice = !!guidance && (guidance.exercise.focus.length > 0 || guidance.exercise.notes.length > 0);
  if (!guidance || !hasAdvice) return null;

  const close = () => setOpen(false);
  const notes = guidance.exercise.notes;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open workouts that suit your report"
        onPress={() => {
          tapSelection();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.bar,
          { bottom: Math.max(insets.bottom, 12) + 8, backgroundColor: p.card, borderColor: p.border, opacity: pressed ? 0.9 : 1 },
        ]}>
        <View style={[styles.barIcon, { backgroundColor: p.accentSoft }]}>
          <Ionicons name="barbell-outline" size={16} color={p.accent} />
        </View>
        <Text style={[styles.barText, { color: p.textStrong }]} numberOfLines={1}>
          Workouts that suit your report
        </Text>
        <Ionicons name="chevron-up" size={16} color={p.muted} />
      </Pressable>
      <BottomSheet visible={open} onClose={close} dragHandleOnly>
        <View style={styles.header}>
          <View style={[styles.headerBadge, { backgroundColor: p.accentSoft }]}>
            <Ionicons name="barbell-outline" size={18} color={p.accent} />
          </View>
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: p.textStrong }]}>Workouts that suit your report</Text>
            <Text style={[styles.subtitle, { color: p.muted }]}>Guidance from your health profile</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close workouts"
            onPress={close}
            hitSlop={8}
            style={({ pressed }) => [
              styles.closeIcon,
              { backgroundColor: p.surface, borderColor: p.border, opacity: pressed ? 0.7 : 1 },
            ]}>
            <Ionicons name="close" size={18} color={p.text} />
          </Pressable>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {guidance.exercise.focus.length > 0 && (
            <View style={[styles.focusCallout, { borderLeftColor: p.accent }]}>
              <Text style={[styles.focus, { color: p.textStrong }]}>{guidance.exercise.focus}</Text>
            </View>
          )}

          {notes.length > 0 && (
            <View style={styles.notesList}>
              {notes.map((note, index) => (
                <View
                  key={index}
                  style={[
                    styles.noteRow,
                    index < notes.length - 1 && { borderBottomWidth: Rule, borderBottomColor: p.border },
                  ]}>
                  <Text style={[styles.noteIndex, { color: p.accent }]}>{String(index + 1).padStart(2, '0')}</Text>
                  <Text style={[styles.noteText, { color: p.text }]}>{note}</Text>
                </View>
              ))}
            </View>
          )}

          <Text style={[styles.disclaimer, { color: p.muted }]}>
            Optional. Your timetable does not change unless you update it yourself. These are suggestions, not a promise of results.
          </Text>
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create a timetable from my report"
            onPress={() => {
              tapSelection();
              close();
              onCreate();
            }}
            style={({ pressed }) => [styles.primaryBtn, { backgroundColor: p.accent, opacity: pressed ? 0.9 : 1 }]}>
            <Ionicons name="calendar-outline" size={17} color={p.onAccent} />
            <Text style={[styles.primaryBtnText, { color: p.onAccent }]}>Create timetable from my report</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    minHeight: 50,
    borderRadius: 16,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
  },
  barIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barText: {
    flex: 1,
    fontFamily: Font.semibold,
    fontSize: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  headerBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Font.bold,
    fontSize: 17,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: Font.regular,
    fontSize: 12.5,
  },
  closeIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    maxHeight: 340,
  },
  scrollContent: {
    gap: 14,
    paddingBottom: 8,
  },
  focusCallout: {
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 2,
  },
  focus: {
    fontFamily: Font.semibold,
    fontSize: 15,
    lineHeight: 21,
  },
  notesList: {
    gap: 0,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 10,
  },
  noteIndex: {
    fontFamily: Font.bold,
    fontSize: 11.5,
    letterSpacing: 0.4,
    paddingTop: 3,
    fontVariant: ['tabular-nums'],
  },
  noteText: {
    flex: 1,
    fontFamily: Font.regular,
    fontSize: 13.5,
    lineHeight: 20,
  },
  disclaimer: {
    fontFamily: Font.regular,
    fontSize: 12,
    lineHeight: 17,
  },
  actions: {
    gap: 10,
    marginTop: 14,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontFamily: Font.semibold,
    fontSize: 15,
  },
});
