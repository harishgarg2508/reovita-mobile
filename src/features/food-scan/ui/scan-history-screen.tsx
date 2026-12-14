import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, NativeScrollEvent, NativeSyntheticEvent, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScrollToTopOnFocus } from '@shared/lib';
import { ConfirmDialog } from '@shared/ui';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { usePalette } from '@shared/ui/theme';
import { useDeleteFoodScan, useFoodScanPhoto, useInfiniteFoodScans, type FoodScanKind, type FoodScanView, type FridgeScanResult, type MealScanResult } from '@entities/food-scan';
import { useIsOffline } from '@shared/lib/network-status';

// How many past scans the history asks for.
const HISTORY_LIMIT = 20;

const ROUTES: Record<FoodScanKind, Href> = { meal: '/(app)/calorie-tracker' as Href, fridge: '/(app)/fridge-scan' as Href };

// A day for the heading of a group: Today, Yesterday, or the date.
function dayLabel(iso: string): string {
  const day = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(day)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return day.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: day.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

const timeLabel = (iso: string): string => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

// Every past scan of one kind (up to 50), newest first and grouped by day, so the person can look back at what was in the fridge or on the plate and
// what was suggested. Tapping a row opens that scan; each row has a delete button with a question first. Pull down to read the list again. Only the
// answers are kept: the photos were never saved.
export function ScanHistoryScreen({ kind, backTo }: { kind: FoodScanKind; backTo?: Href }) {
  const offline = useIsOffline();
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnFocus(scrollRef);
  const history = useInfiniteFoodScans(kind, HISTORY_LIMIT);
  // All pages so far, newest first. More are read as the person scrolls near the end.
  const items = useMemo(() => (history.data?.pages ?? []).flat(), [history.data]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 400 && history.hasNextPage && !history.isFetchingNextPage) {
      void history.fetchNextPage();
    }
  };
  const remove = useDeleteFoodScan();
  const [deleting, setDeleting] = useState<FoodScanView | null>(null);

  const groups = useMemo(() => {
    const out: { label: string; items: FoodScanView[] }[] = [];
    for (const item of items) {
      const label = dayLabel(item.created_at);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(item);
      else out.push({ label, items: [item] });
    }
    return out;
  }, [items]);

  const title = kind === 'fridge' ? 'Fridge scans' : 'Meal scans';
  const icon = kind === 'fridge' ? 'nutrition-outline' : 'restaurant-outline';
  const back = () => goBackOr(router, backTo ?? ROUTES[kind]);

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={[styles.round, { backgroundColor: p.card, borderColor: p.border }]}>
          <Ionicons name="chevron-back" size={20} color={p.text} />
        </Pressable>
        <Text style={[styles.title, { color: p.text }]}>{title}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={200}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={offline ? undefined : <RefreshControl refreshing={history.isRefetching && !history.isPending} onRefresh={() => void history.refetch()} tintColor={p.accent} />}>
        {history.isPending ? <ActivityIndicator color={p.accent} style={{ marginTop: 40 }} /> : null}
        {history.isError ? (
          <View style={[styles.stateCard, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[styles.cardTitle, { color: p.text }]}>Could not load your scans</Text>
            <Pressable accessibilityRole="button" onPress={() => void history.refetch()} style={[styles.primary, { backgroundColor: p.accent }]}>
              <Text style={styles.primaryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {history.isSuccess && items.length === 0 ? (
          <View style={[styles.stateCard, { backgroundColor: p.card, borderColor: p.border }]}>
            <Ionicons name={icon} size={34} color={p.muted} />
            <Text style={[styles.cardTitle, { color: p.text }]}>{kind === 'fridge' ? 'No fridge scans yet' : 'No meal scans yet'}</Text>
            <Text style={[styles.cardText, { color: p.muted, textAlign: 'center' }]}>
              {kind === 'fridge' ? 'Scan your fridge and the answer is kept here, so you can come back to the meals it suggested.' : 'Scan a meal and the answer is kept here.'}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => router.push(ROUTES[kind])} style={[styles.primary, { backgroundColor: p.accent }]}>
              <Text style={styles.primaryText}>{kind === 'fridge' ? 'Scan my fridge' : 'Scan my meal'}</Text>
            </Pressable>
          </View>
        ) : null}

        {groups.map((group) => (
          <View key={group.label} style={styles.group}>
            <View style={styles.groupHead}>
              <Text style={[styles.groupLabel, { color: p.muted }]}>{group.label}</Text>
              {kind === 'meal' ? (
                <Text style={[styles.groupTotal, { color: p.text }]}>
                  {group.items.reduce((sum, item) => sum + (item.result as MealScanResult).total.calories, 0)} kcal
                  {group.items.length > 1 ? ` · ${group.items.length} meals` : ''}
                </Text>
              ) : null}
            </View>
            {group.items.map((item) => (
              // The open area and the delete button are side by side: a button cannot hold a button on the web.
              <View key={item.id} style={[styles.row, { backgroundColor: p.card, borderColor: p.border }]}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/(app)/food-scan/[id]', params: { id: item.id } } as Href)}
                  style={styles.rowMain}>
                  {kind === 'meal' ? (
                    <MealPhoto id={item.id} hasPhoto={item.has_photo} />
                  ) : (
                    <View style={[styles.iconBox, { backgroundColor: p.accentSoft }]}>
                      <Ionicons name={icon} size={20} color={p.accent} />
                    </View>
                  )}
                  <View style={styles.rowText}>
                    {kind === 'fridge' ? <FridgeSummary result={item.result as FridgeScanResult} time={timeLabel(item.created_at)} /> : <MealSummary result={item.result as MealScanResult} time={timeLabel(item.created_at)} />}
                  </View>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Delete scan" hitSlop={8} onPress={() => setDeleting(item)}>
                  <Ionicons name="trash-outline" size={18} color={p.muted} />
                </Pressable>
              </View>
            ))}
          </View>
        ))}
        {history.isFetchingNextPage ? <ActivityIndicator color={p.accent} style={{ marginVertical: 16 }} /> : null}
      </ScrollView>

      <ConfirmDialog
        visible={deleting !== null}
        title="Delete this scan?"
        message="It is removed from your history. This cannot be undone."
        confirmLabel="Delete"
        busy={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSettled: () => setDeleting(null) });
        }}
        onCancel={() => setDeleting(null)}
      />
    </View>
  );
}

// The photo of a meal scan in the list, so the person sees the food. A plain tile shows until the photo is read, or when there is none.
function MealPhoto({ id, hasPhoto }: { id: string; hasPhoto: boolean }) {
  const p = usePalette();
  const photo = useFoodScanPhoto(id, hasPhoto);
  if (photo.data) return <Image source={{ uri: photo.data }} style={styles.photo} accessibilityIgnoresInvertColors />;
  return (
    <View style={[styles.iconBox, { backgroundColor: p.accentSoft }]}>
      <Ionicons name="restaurant-outline" size={20} color={p.accent} />
    </View>
  );
}

function FridgeSummary({ result, time }: { result: FridgeScanResult; time: string }) {
  const p = usePalette();
  const names = result.ingredients.slice(0, 4).map((i) => i.name);
  const more = result.ingredients.length - names.length;
  const top = result.meal_ideas[0]?.name;
  return (
    <>
      <Text numberOfLines={1} style={[styles.cardTitle, { color: p.text }]}>
        {result.ingredients.length} {result.ingredients.length === 1 ? 'food' : 'foods'} seen · {time}
      </Text>
      <Text numberOfLines={1} style={[styles.cardText, { color: p.muted }]}>
        {names.join(', ')}
        {more > 0 ? ` and ${more} more` : ''}
      </Text>
      {top ? (
        <Text numberOfLines={1} style={[styles.cardText, { color: p.accent }]}>
          {result.meal_ideas.length} meal {result.meal_ideas.length === 1 ? 'idea' : 'ideas'} · {top}
        </Text>
      ) : null}
    </>
  );
}

function MealSummary({ result, time }: { result: MealScanResult; time: string }) {
  const p = usePalette();
  return (
    <>
      <Text numberOfLines={1} style={[styles.cardTitle, { color: p.text }]}>{result.dish_name}</Text>
      <Text numberOfLines={1} style={[styles.cardText, { color: p.muted }]}>
        {result.total.calories} kcal · {result.total.protein_g} g protein · {time}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingBottom: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  spacer: { width: 40, height: 40 },
  title: { fontFamily: 'Poppins_600SemiBold', fontSize: 18, letterSpacing: -0.2 },
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 14 },
  group: { gap: 8 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  groupTotal: { fontSize: 12.5, fontWeight: '800' },
  groupLabel: { fontSize: 12.5, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, padding: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  iconBox: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 52, height: 52, borderRadius: 14 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 14.5, fontWeight: '800' },
  cardText: { fontSize: 13, lineHeight: 18 },
  stateCard: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 18, padding: 20, marginTop: 24 },
  primary: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, alignSelf: 'stretch' },
  primaryText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
});
