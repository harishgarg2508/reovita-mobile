import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '@shared/ui';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState, useRef, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@shared/ui';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Font, usePalette, useResolvedScheme } from '@shared/ui/theme';
import { FridgeResultView, MealResultView, useDeleteFoodScan, useFoodScan, useFoodScanPhoto, useSaveFoodScanServings, type FridgeScanResult, type MealScanResult } from '@entities/food-scan';
import { useScrollToTopOnFocus } from '@shared/lib';

import { useMoreFridgeIdeas } from '../model/use-more-fridge-ideas';
import { FixResults } from './fix-results';

// One scan: the answer of Scan My Meal or Scan My Fridge, with the disclaimer. It can be deleted from here.
export function ScanResultScreen({ id }: { id: string }) {
  // Back at the top each time the screen is opened again.
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnFocus(scrollRef);
  const p = usePalette();
  const scheme = useResolvedScheme();
  const mintTile = scheme === 'dark' ? '#12261B' : '#EEF8F2';
  const accentGreen = scheme === 'dark' ? '#6FD08C' : '#1F6F3F';
  const router = useRouter();
  const moreIdeas = useMoreFridgeIdeas(id);
  const insets = useSafeAreaInsets();
  const scan = useFoodScan(id);
  const remove = useDeleteFoodScan();
  const saveServings = useSaveFoodScanServings(id);
  // Servings are saved 600 ms after the last change, so quick taps on the stepper make one save. A change still waiting is saved when the screen is left.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingServings = useRef<number | null>(null);
  const mutateServings = saveServings.mutate;
  const flushServings = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (pendingServings.current !== null) {
      mutateServings(pendingServings.current);
      pendingServings.current = null;
    }
  }, [mutateServings]);
  const queueServings = (servings: number) => {
    pendingServings.current = servings;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flushServings, 600);
  };
  useEffect(() => () => flushServings(), [flushServings]);
  const [confirming, setConfirming] = useState(false);
  // A meal scan goes back to the calorie tracker (also when the link was opened directly, without a return query).
  const back = () => goBackOr(router, (scan.data?.kind === 'fridge' ? '/(app)/(tabs)/dashboard' : '/(app)/calorie-tracker?home=true') as Href);

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <ScreenHeader
        style={{ paddingHorizontal: 22 }}
        onBack={back}
        title={scan.data?.kind === 'fridge' ? 'Your fridge' : 'Meal details'}
        right={<><View style={styles.actions}>{scan.data ? ( <Pressable accessibilityRole="button" accessibilityLabel="Delete scan" hitSlop={8} onPress={() => setConfirming(true)} style={[styles.round, { backgroundColor: mintTile }]}><Ionicons name="trash-outline" size={18} color={accentGreen} /></Pressable> ) : null}</View></>}
      />

      {scan.isPending ? <ActivityIndicator color={p.accent} style={{ marginTop: 40 }} /> : null}
      {scan.isError ? <Text style={[styles.note, { color: p.muted }]}>This scan is not available. It may have been deleted.</Text> : null}
      {scan.data ? (
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
          {scan.data.kind === 'fridge' ? (
            <FridgeResultView
              result={scan.data.result as FridgeScanResult}
              thumb={scan.data.has_photo ? <ScanPhoto id={id} /> : undefined}
              onMoreIdeas={moreIdeas.request}
              moreState={{ phase: moreIdeas.phase, failure: moreIdeas.failure }}
            />
          ) : (
            <MealResultView
              result={scan.data.result as MealScanResult}
              thumb={scan.data.has_photo ? <ScanPhoto id={id} /> : undefined}
              initialServings={(scan.data.result as { servings?: number }).servings ?? 1}
              onServingsChange={queueServings}
            />
          )}
        </ScrollView>
      ) : null}

      {scan.data && scan.data.kind === 'meal' ? (
        <View style={[styles.footer, { backgroundColor: p.bg, borderTopColor: p.border, paddingBottom: insets.bottom + 12 }]}>
          <FixResults id={id} />
        </View>
      ) : null}

      <ConfirmDialog
        visible={confirming}
        title="Delete this scan?"
        message="It is removed from your history. This cannot be undone."
        confirmLabel="Delete"
        busy={remove.isPending}
        onConfirm={() => remove.mutate(id, { onSuccess: () => { setConfirming(false); back(); }, onSettled: () => setConfirming(false) })}
        onCancel={() => setConfirming(false)}
      />
    </View>
  );
}

// The photo that was scanned, as a small picture next to the name in the answer. A grey box with a spinner holds its place while it loads.
// Tapping the small picture opens the whole photo on the screen, with the full image shown as it was taken.
function ScanPhoto({ id }: { id: string }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const photo = useFoodScanPhoto(id, true);
  const [full, setFull] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show the full photo"
        disabled={!photo.data}
        onPress={() => setFull(true)}
        style={[styles.photoBox, { backgroundColor: p.surface }]}>
        {photo.data ? <Image source={{ uri: photo.data }} style={styles.photo} resizeMode="cover" accessibilityLabel="The photo you scanned" /> : photo.isError ? null : <ActivityIndicator color={p.accent} />}
      </Pressable>
      <Modal visible={full && !!photo.data} transparent animationType="fade" onRequestClose={() => setFull(false)}>
        <View style={styles.fullBackdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close the photo" hitSlop={12} onPress={() => setFull(false)} style={[styles.fullClose, { top: insets.top + 8 }]}>
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
          {photo.data ? <Image source={{ uri: photo.data }} style={styles.fullImage} resizeMode="contain" accessibilityLabel="The photo you scanned, full size" /> : null}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  photoBox: { width: '100%', height: '100%', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%' },
  fullBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center' },
  fullImage: { width: '100%', height: '100%' },
  fullClose: { position: 'absolute', right: 16, zIndex: 2, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingBottom: 10 },
  round: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  roundSpacer: { width: 36, height: 36 },
  actions: { flexDirection: 'row', gap: 8 },
  footer: { paddingHorizontal: 22, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  title: { fontFamily: Font.semibold, fontSize: 17, letterSpacing: -0.2 },
  body: { paddingHorizontal: 22, paddingTop: 4 },
  note: { fontSize: 14, textAlign: 'center', marginTop: 40, paddingHorizontal: 24 },
});
