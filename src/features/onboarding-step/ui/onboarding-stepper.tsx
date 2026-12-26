import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ElementRef, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'react-redux';

import { Button } from '@shared/ui/button';
import { tapConfirm } from '@shared/lib';
import { useFormColors, type FormColors } from '@shared/ui/theme/form-colors';

import { useProfileCompleteness } from '@entities/profile';
import { stepHref, type OnboardingStepNumber } from '../model/step-href';
import { useSaveStep } from '../model/use-save-step';
import { useStepSaved } from '../model/use-step-saved';
import { missingFields } from '../model/missing-fields';
import { basicsFromSaved, historyFromSaved, lifestyleFromSaved } from '../model/saved-to-draft';
import { useBasicsDraft, useHistoryDraft, useLifestyleDraft } from '../model/use-onboarding-drafts';
import type { BasicsInput, HistoryInput, LifestyleInput } from '../model/onboarding.types';
import { StepConditionsForm } from './step-conditions-form';
import { StepHeaderBadge } from '@shared/ui/step-header-badge';
import { StepIdentityForm } from './step-identity-form';
import { StepLifestyleForm } from './step-lifestyle-form';
import { StepReportPrompt } from './step-report-prompt';

const STEP_DATA = [
  { title: 'Vitals', subtitle: 'A few basics. A better picture of you.' },
  { title: 'Medical History', subtitle: 'Your context, at your pace.' },
  { title: 'Lifestyle & Habits', subtitle: 'Tell us about your daily routines' },
  { title: 'Your First Report', subtitle: 'Upload a lab report to get instant interpretation' },
];

export function OnboardingStepper({ step }: { step: number }) {
  const router = useRouter();
  // ?edit=true comes from the profile's Edit buttons: no step progress or step flow, only an Update button.
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === 'true';
  const insets = useSafeAreaInsets();
  const colors = useFormColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const save = useSaveStep();

  const [basics, setBasics] = useState<BasicsInput | null>(null);
  const [history, setHistory] = useState<HistoryInput | null>(null);
  // True while a condition search list is open: the page then stops scrolling, so the list gets the scroll.
  const [listOpen, setListOpen] = useState(false);
  const [lifestyle, setLifestyle] = useState<LifestyleInput | null>(null);
  // Set on the first Continue press that finds missing fields, so they can be highlighted.
  const [attempted, setAttempted] = useState(false);
  // Once the report step is complete on the server, Step 4 is not shown again.
  const status = useProfileCompleteness();
  const reportsDone = status.data?.steps.reports === true;
  useEffect(() => {
    if (step === 4 && reportsDone) router.replace('/(app)/(tabs)/dashboard');
  }, [step, reportsDone, router]);

  // Fill the step with the values already saved on the server. Done once each time the step opens.
  const saved = useStepSaved(step as OnboardingStepNumber, step !== 4);
  const [, patchBasics] = useBasicsDraft();
  const [, patchHistory] = useHistoryDraft();
  const [, patchLifestyle] = useLifestyleDraft();
  const prefilled = useRef(false);
  // The form as it stands right after it was filled from the server. Update is enabled only when the form differs from this.
  const [baselineJson, setBaselineJson] = useState<string | null>(null);
  const store = useStore();
  useEffect(() => {
    if (prefilled.current || !saved.data) return;
    prefilled.current = true;
    if (step === 1) patchBasics(basicsFromSaved(saved.data));
    if (step === 2) patchHistory(historyFromSaved(saved.data));
    if (step === 3) patchLifestyle(lifestyleFromSaved(saved.data));
    // The store already holds the filled draft here. The baseline is read from it on the next tick, so the state update is not made inside the effect.
    queueMicrotask(() => {
      const onboarding = (store.getState() as { onboarding: Record<'basics' | 'history' | 'lifestyle', unknown> }).onboarding;
      setBaselineJson(stableJson(step === 1 ? onboarding.basics : step === 2 ? onboarding.history : onboarding.lifestyle));
    });
  }, [saved.data, step, store, patchBasics, patchHistory, patchLifestyle]);

  // Required fields still empty, and the scroll position of each field, so Next can scroll to the first one.
  const [basicsNow] = useBasicsDraft();
  const [historyNow] = useHistoryDraft();
  const [lifestyleNow] = useLifestyleDraft();
  const missing = missingFields(step, basicsNow, historyNow, lifestyleNow);
  const draftNow = step === 1 ? basicsNow : step === 2 ? historyNow : lifestyleNow;

  // In edit mode the Update button stays disabled until the form differs from the saved values it was filled with.
  const dirty = !saved.data ? true : baselineJson === null ? false : stableJson(draftNow) !== baselineJson;
  const shownMissing = attempted ? missing : [];
  const scrollRef = useRef<ElementRef<typeof ScrollView>>(null);
  const fieldY = useRef<Record<string, number>>({});
  const bodyY = useRef(0);
  function onFieldLayout(name: string, y: number) {
    fieldY.current[name] = y;
  }
  function scrollToField(name: string) {
    const y = bodyY.current + (fieldY.current[name] ?? 0);
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
  }

  // When the condition list opens, bring the search and its list to the top of the page, so the results are seen and can be scrolled.
  useEffect(() => {
    if (listOpen) scrollToField('conditions');
  }, [listOpen]);

  const current = STEP_DATA[Math.min(step - 1, STEP_DATA.length - 1)];

  function next() {
    // Step 3 is the last step of setup. The report upload (step 4) is skipped, a report can be added from the dashboard.
    if (step < 3) {
      router.replace(stepHref((step + 1) as OnboardingStepNumber));
    } else {
      router.replace('/(app)/(tabs)/dashboard');
    }
  }

  function back() {
    if (step > 1) {
      router.replace(stepHref((step - 1) as OnboardingStepNumber));
    } else {
      router.replace('/(app)/(tabs)/dashboard');
    }
  }

  async function onSave() {
    tapConfirm();
    // Check the required fields here first. No request is sent until they are valid.
    if (missing.length > 0) {
      setAttempted(true);
      scrollToField(missing[0]);
      return;
    }
    // A failed save is shown under the button (save.error). It must not escape as an uncaught error, which would take down the screen.
    try {
      if (step === 1 && basics) await save.mutateAsync({ step: 1, body: basics });
      if (step === 2 && history) {
        await save.mutateAsync({ step: 2, body: history });
      }
      if (step === 3 && lifestyle) await save.mutateAsync({ step: 3, body: lifestyle });
    } catch {
      // The reason is shown under the button (save.error).
      return;
    }
    if (editing) {
      // Opened straight on an edit link there is no screen behind it, so go to the dashboard instead.
      goBackOr(router, '/dashboard');
      return;
    }
    next();
  }


  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        nestedScrollEnabled={true}
        // A tap on a row in an open list must select it, not only close the keyboard.
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: insets.top + 16,
            paddingBottom: Math.max(insets.bottom, 16) + 16,
          },
        ]}>
        {/* Top Header: Logo on left, stylized icon on right, step progress, bold title */}
        <View style={styles.headerSection}>
          <View style={styles.headerLeft}>
            {/* Logo at the left */}
            <View style={styles.brandRow}>
              <Image
                source={require('../../../shared/assets/images/reovita-logo.webp')}
                style={styles.brandMark}
                resizeMode="contain"
              />
              <Text style={styles.brandName}>Reovita</Text>
            </View>

            {/* How much steps: pill badge and progress indicator */}
            {editing ? null : (
            <View style={styles.stepRow}>
              <View style={styles.segments}>
                {[1, 2, 3].map((n) => (
                  <View key={n} style={[styles.segment, n <= step && styles.segmentOn]} />
                ))}
              </View>
              <Text style={styles.stepBadge}>Step {step} of 3</Text>
            </View>
            )}

            {/* Header title properly bolded for each step */}
            <Text style={styles.title}>{current.title}</Text>
            <Text style={styles.subtitle}>{current.subtitle}</Text>
          </View>

          {/* Icon in the top right */}
          <View style={styles.headerRight}>
            <StepHeaderBadge step={step} size={64} />
          </View>
        </View>

        {/* Step Content */}
        <View style={styles.stepBody} onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}>
          {step === 1 ? <StepIdentityForm onChange={setBasics} missing={shownMissing} onFieldLayout={onFieldLayout} /> : null}
          {step === 2 ? <StepConditionsForm onChange={setHistory} missing={shownMissing} onFieldLayout={onFieldLayout} onSearchOpenChange={setListOpen} onRevealField={scrollToField} /> : null}
          {step === 3 ? <StepLifestyleForm onChange={setLifestyle} missing={shownMissing} onFieldLayout={onFieldLayout} /> : null}
          {step === 4 ? (
            <StepReportPrompt
              onChoose={() => router.push({ pathname: '/onboarding/upload', params: { pick: '1' } })}
              onSkip={() => router.replace('/(app)/(tabs)/dashboard')}
            />
          ) : null}
        </View>
      </ScrollView>

      {/* Footer Actions */}
      <View style={[styles.footerFixed, { paddingBottom: Math.max(insets.bottom, 20) + 8 }]}>
        <View style={styles.actionWrap}>
          {step === 1 ? (
            <View style={styles.requiredPill}>
              <Ionicons name="information-circle-outline" size={16} color={colors.muted} />
              <Text style={styles.requiredPillText}>All fields are required</Text>
            </View>
          ) : null}
          <View style={styles.buttonGroup}>
            {editing ? (
              <View style={styles.nextGroupItem}>
                <Button label="Update" disabled={save.isPending || !dirty} onPress={onSave} />
              </View>
            ) : null}
            {!editing && step > 1 && step < 4 ? (
              <>
                <Pressable accessibilityRole="button" onPress={back} style={styles.skipButton}>
                  <Text style={styles.skipButtonText}>Back</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={next} style={styles.skipButton}>
                  <Text style={styles.skipButtonText}>Skip</Text>
                </Pressable>
              </>
            ) : null}
            {!editing && step === 4 ? (
              <>
                <Pressable accessibilityRole="button" onPress={next} style={styles.skipButton}>
                  <Text style={styles.skipButtonText}>Skip</Text>
                </Pressable>
                <View style={styles.nextGroupItem}>
                  <Button
                    label="Upload report"
                    onPress={() => router.push({ pathname: '/onboarding/upload', params: { pick: '1' } })}
                  />
                </View>
              </>
            ) : editing ? null : (
            <View style={styles.nextGroupItem}>
              <Button
                label={step >= 3 ? 'Submit' : step === 1 ? 'Continue' : 'Next'}
                disabled={save.isPending}
                onPress={onSave}
              />
            </View>
            )}
          </View>
        </View>

        {save.isError ? (
          <View style={styles.errorRow}>
            <Ionicons name="information-circle-outline" size={14} color={colors.error} />
            <Text style={styles.errorText}>{save.error?.message || 'Could not save this step. Please check your entries.'}</Text>
            {/* Nothing the user entered is cleared by a failed save, so Retry sends the same list again. */}
            <Pressable accessibilityRole="button" onPress={onSave} hitSlop={8}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// JSON with keys sorted, so two objects with the same values compare equal whatever order their keys were set in. The random ids
// given to items (custom relations, medications) are left out, so reloading the same values is not a change.
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const record = v as Record<string, unknown>;
      return Object.keys(record)
        .filter((k) => k !== 'id')
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = record[k];
          return acc;
        }, {});
    }
    return v;
  });
}

const createStyles = (colors: FormColors) =>
  StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    paddingHorizontal: 20,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  headerSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerLeft: {
    flex: 1,
    paddingRight: 10,
    gap: 8,
  },
  headerRight: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  brandMark: {
    width: 28,
    height: 24,
  },
  brandName: {
    fontFamily: 'Poppins_600SemiBold',
    fontSize: 18,
    color: colors.textStrong,
    letterSpacing: -0.3,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 2,
  },
  // Three segments for the three steps, and the step in words beside them.
  segments: { flexDirection: 'row', gap: 4 },
  segment: { width: 22, height: 4, borderRadius: 2, backgroundColor: colors.border },
  segmentOn: { backgroundColor: colors.accentFill },
  stepBadge: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 13,
    color: colors.muted,
  },
  title: {
    fontFamily: 'Poppins_600SemiBold',
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: colors.textStrong,
    marginTop: 2,
  },
  subtitle: {
    fontFamily: 'Poppins_400Regular',
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.muted,
  },
  stepBody: {
    flex: 1,
    marginTop: 18,
    marginBottom: 24,
  },
  requiredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 32,
    marginBottom: 8,
  },
  requiredPillText: {
    fontFamily: 'Poppins_400Regular',
    fontSize: 13,
    color: colors.muted,
  },
  footerFixed: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  actionWrap: {
    width: '100%',
    marginTop: 'auto',
  },
  buttonGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  skipButton: {
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  skipButtonText: {
    fontFamily: 'Poppins_600SemiBold',
    fontSize: 15,
    color: colors.accent,
  },
  nextGroupItem: {
    flex: 1,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  retryText: { fontFamily: 'Poppins_600SemiBold', fontSize: 13, color: colors.accent, textDecorationLine: 'underline' },
  errorText: {
    fontFamily: 'Poppins_400Regular',
    color: colors.error,
    fontSize: 13,
    textAlign: 'center',
  },
});
