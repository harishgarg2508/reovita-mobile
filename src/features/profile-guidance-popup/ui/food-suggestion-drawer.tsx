import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useProfile } from '@entities/unified-profile';
import { tapSelection } from '@shared/lib';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { Font, Rule, usePalette } from '@shared/ui/theme';

// A bottom drawer on the dietary chart. The calorie target is left as the chart set it. These foods can help fill it.
export function FoodSuggestionDrawer({
  onRedesign,
  redesigning = false,
  redesignFailed = false,
  canRedesign = false,
  redesignLabel = 'Redesign my plan',
  onUpdateIdeas,
  updatingIdeas = false,
  ideasFailed = false,
}: {
  onRedesign?: () => void;
  redesigning?: boolean;
  redesignFailed?: boolean;
  canRedesign?: boolean;
  redesignLabel?: string;
  onUpdateIdeas?: () => void;
  updatingIdeas?: boolean;
  ideasFailed?: boolean;
} = {}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const [open, setOpen] = useState(false);
  const guidance = profile.data?.guidance;
  // Shown only when the report has given some food or nutrition advice.
  const hasAdvice =
    !!guidance &&
    (guidance.nutrition.focus.length > 0 ||
      guidance.nutrition.notes.length > 0 ||
      guidance.recipes.favour.length > 0 ||
      guidance.recipes.limit.length > 0);
  if (!guidance || !hasAdvice) return null;

  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open foods that suit your report"
        onPress={() => {
          tapSelection();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.bar,
          { bottom: Math.max(insets.bottom, 12) + 8, backgroundColor: p.card, borderColor: p.border, opacity: pressed ? 0.85 : 1 },
        ]}>
        <View style={[styles.barBadge, { backgroundColor: p.accentSoft }]}>
          <Ionicons name="nutrition-outline" size={16} color={p.accent} />
        </View>
        <Text style={[styles.barText, { color: p.textStrong }]}>Foods that suit your report</Text>
        <Ionicons name="chevron-up" size={18} color={p.muted} />
      </Pressable>

      <BottomSheet visible={open} onClose={close} dragHandleOnly>
        <View style={styles.header}>
          <View style={[styles.headerBadge, { backgroundColor: p.accentSoft }]}>
            <Ionicons name="leaf-outline" size={20} color={p.accent} />
          </View>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: p.textStrong }]}>Foods that suit your report</Text>
            <Text style={[styles.subtitle, { color: p.muted }]}>
              Optional suggestions · calorie target stays the same
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close foods"
            onPress={close}
            hitSlop={8}
            style={[styles.closeIconBtn, { backgroundColor: p.surface, borderColor: p.border }]}>
            <Ionicons name="close" size={18} color={p.textStrong} />
          </Pressable>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {guidance.nutrition.focus ? (
            <View style={[styles.focusCallout, { borderLeftColor: p.accent }]}>
              <Text style={[styles.focus, { color: p.textStrong }]}>{guidance.nutrition.focus}</Text>
            </View>
          ) : null}

          {guidance.nutrition.notes.length > 0 ? (
            <View style={[styles.ruledList, { borderTopColor: p.border }]}>
              {guidance.nutrition.notes.map((note, index) => (
                <View key={index} style={[styles.noteRow, { borderBottomColor: p.border }]}>
                  <Text style={[styles.noteNum, { color: p.accent }]}>{String(index + 1).padStart(2, '0')}</Text>
                  <Text style={[styles.noteText, { color: p.text }]}>{note}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {guidance.recipes.favour.length > 0 ? (
            <View style={[styles.tagSection, { borderColor: p.border, backgroundColor: p.surface }]}>
              <Text style={[styles.tagHeading, { color: p.accent }]}>Favour</Text>
              <Text style={[styles.tagBody, { color: p.text }]}>{guidance.recipes.favour.join(', ')}</Text>
            </View>
          ) : null}

          {guidance.recipes.limit.length > 0 ? (
            <View style={[styles.tagSection, { borderColor: p.border, backgroundColor: p.surface }]}>
              <Text style={[styles.tagHeading, { color: p.red }]}>Go easy on</Text>
              <Text style={[styles.tagBody, { color: p.text }]}>{guidance.recipes.limit.join(', ')}</Text>
            </View>
          ) : null}

          <Text style={[styles.disclaimer, { color: p.muted }]}>
            Nothing changes your plan unless you tap {redesignLabel}. These are suggestions, not a promise of results.
          </Text>
        </ScrollView>

        {(ideasFailed || redesignFailed) ? (
          <Text style={[styles.errorText, { color: p.red }]}>
            {redesignFailed ? 'Your plan could not be redesigned just now. Try again.' : 'New meal ideas could not be made just now. Try again.'}
          </Text>
        ) : null}

        {(onRedesign || onUpdateIdeas) ? (
          <View style={styles.actions}>
            {onRedesign ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add these foods to my diet"
                accessibilityState={{ disabled: !canRedesign || redesigning }}
                disabled={!canRedesign || redesigning}
                onPress={() => {
                  tapSelection();
                  onRedesign();
                }}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: p.accent, opacity: !canRedesign || redesigning ? 0.5 : pressed ? 0.86 : 1 },
                ]}>
                {redesigning ? (
                  <ActivityIndicator size="small" color={p.onAccent} />
                ) : (
                  <Text style={[styles.primaryBtnText, { color: p.onAccent }]}>{redesignLabel}</Text>
                )}
              </Pressable>
            ) : null}

            {onUpdateIdeas ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Update the meal ideas from this scan"
                accessibilityState={{ disabled: updatingIdeas }}
                disabled={updatingIdeas}
                onPress={() => {
                  tapSelection();
                  onUpdateIdeas();
                }}
                style={({ pressed }) => [
                  onRedesign ? styles.secondaryBtn : styles.primaryBtn,
                  onRedesign
                    ? { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1 }
                    : { backgroundColor: p.accent },
                  { opacity: updatingIdeas ? 0.5 : pressed ? 0.84 : 1 },
                ]}>
                {updatingIdeas ? (
                  <ActivityIndicator size="small" color={onRedesign ? p.accent : p.onAccent} />
                ) : (
                  <>
                    <Ionicons name="sparkles-outline" size={16} color={onRedesign ? p.accent : p.onAccent} />
                    <Text style={[styles.secondaryBtnText, { color: onRedesign ? p.textStrong : p.onAccent }]}>
                      Update meal ideas
                    </Text>
                  </>
                )}
              </Pressable>
            ) : null}
          </View>
        ) : null}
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
  barBadge: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  barText: { flex: 1, fontFamily: Font.semibold, fontSize: 14.5 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerBadge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1, gap: 2 },
  title: { fontFamily: Font.bold, fontSize: 17 },
  subtitle: { fontFamily: Font.regular, fontSize: 12 },
  closeIconBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { maxHeight: 340 },
  scrollContent: { gap: 14, paddingBottom: 4 },
  focusCallout: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 2 },
  focus: { fontFamily: Font.semibold, fontSize: 14.5, lineHeight: 21 },
  ruledList: { borderTopWidth: Rule },
  noteRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingVertical: 10, borderBottomWidth: Rule },
  noteNum: { fontFamily: Font.semibold, fontSize: 11.5, fontVariant: ['tabular-nums'], width: 18 },
  noteText: { flex: 1, fontFamily: Font.regular, fontSize: 13.5, lineHeight: 19 },
  tagSection: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 3 },
  tagHeading: { fontFamily: Font.semibold, fontSize: 12.5 },
  tagBody: { fontFamily: Font.regular, fontSize: 13, lineHeight: 19 },
  disclaimer: { fontFamily: Font.regular, fontSize: 12, lineHeight: 17 },
  errorText: { fontFamily: Font.medium, fontSize: 12.5 },
  actions: { gap: 8, paddingTop: 2 },
  primaryBtn: { minHeight: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { fontFamily: Font.semibold, fontSize: 15 },
  secondaryBtn: { minHeight: 46, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryBtnText: { fontFamily: Font.semibold, fontSize: 14.5 },
});
