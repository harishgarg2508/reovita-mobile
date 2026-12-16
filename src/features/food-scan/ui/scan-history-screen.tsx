import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, NativeScrollEvent, NativeSyntheticEvent, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDeleteFoodScan, useFoodScanPhoto, useInfiniteFoodScans, type FoodScanKind, type FoodScanView, type FridgeScanResult, type MealScanResult } from '@entities/food-scan';
import { tapConfirm, tapSelection, useScrollToTopOnFocus } from '@shared/lib';
import { useIsOffline } from '@shared/lib/network-status';
import { ConfirmDialog } from '@shared/ui';
import { AnimatedDock, type DockItem } from '@shared/ui/bottom-dock';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Font, usePalette, useResolvedScheme } from '@shared/ui/theme';

// How many past scans the history asks for.
const HISTORY_LIMIT = 20;

const ROUTES: Record<FoodScanKind, Href> = { meal: '/(app)/meal-scan' as Href, fridge: '/(app)/fridge-scan' as Href };

// A day for the heading of a group: Today, Yesterday, or the date.
function dayLabel(iso: string): string {
  const day = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(day)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return day.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: day.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

const timeLabel = (iso: string): string => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

// Every past scan of one kind, newest first and grouped by day inside clean day cards.
export function ScanHistoryScreen({ kind, backTo }: { kind: FoodScanKind; backTo?: Href }) {
  const offline = useIsOffline();
  const p = usePalette();
  const scheme = useResolvedScheme();
  const dark = scheme === 'dark';

  const mint = dark ? '#12261B' : '#EEF8F2';
  const mintBadge = dark ? '#183626' : '#E6F5EC';
  const accent = dark ? '#6FD08C' : '#1F6F3F';
  const onAccent = dark ? '#0F1115' : '#FFFFFF';

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnFocus(scrollRef);
  const history = useInfiniteFoodScans(kind, HISTORY_LIMIT);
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

  const isTrackerHistory = kind === 'meal' && backTo === '/(app)/calorie-tracker';
  const title = kind === 'fridge' ? 'Fridge scans' : 'Meal history';
  const icon = kind === 'fridge' ? 'nutrition-outline' : 'restaurant-outline';
  const back = () => goBackOr(router, backTo ?? ROUTES[kind]);

  const dockLeft: DockItem[] = [
    {
      key: 'today',
      label: 'Today',
      focused: false,
      renderIcon: (color) => <Ionicons name="home-outline" size={21} color={color} />,
      onPress: () => {
        tapSelection();
        router.replace({ pathname: '/(app)/calorie-tracker', params: { home: 'true' } } as Href);
      },
    },
    {
      key: 'progress',
      label: 'Progress',
      focused: false,
      renderIcon: (color) => <Ionicons name="trending-up-outline" size={20} color={color} />,
      onPress: () => {
        tapSelection();
        router.replace({ pathname: '/(app)/calorie-tracker', params: { progress: 'true' } } as Href);
      },
    },
  ];

  const dockRight: DockItem[] = [
    {
      key: 'meals',
      label: 'Meals',
      focused: true,
      renderIcon: (color) => <Ionicons name="restaurant" size={20} color={color} />,
      onPress: () => {
        tapSelection();
      },
    },
    {
      key: 'plan',
      label: 'Plan',
      focused: false,
      renderIcon: (color) => <Ionicons name="options-outline" size={20} color={color} />,
      onPress: () => {
        tapSelection();
        router.replace({ pathname: '/(app)/calorie-tracker', params: { settings: 'true' } } as Href);
      },
    },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 16) + 6 }]}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          onPress={back}
          style={({ pressed }) => [styles.backTile, { backgroundColor: mint, opacity: pressed ? 0.78 : 1 }]}>
          <Ionicons name="chevron-back" size={20} color={accent} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: p.textStrong }]}>{title}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={200}
        contentContainerStyle={[
          styles.body,
          { paddingBottom: insets.bottom + (isTrackerHistory ? 110 : 32) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          offline
            ? undefined
            : <RefreshControl refreshing={history.isRefetching && !history.isPending} onRefresh={() => void history.refetch()} tintColor={accent} />
        }>
        <View style={styles.intro}>
          <Text style={[styles.eyebrow, { color: accent }]}>
            {kind === 'fridge' ? 'KITCHEN LOG' : 'FOOD DIARY'}
          </Text>
          <Text style={[styles.pageTitle, { color: p.textStrong }]}>{title}</Text>
          <Text style={[styles.pageSubtitle, { color: p.muted }]}>
            {kind === 'fridge' ? 'Review your past fridge scans by day.' : 'Review what you logged by day.'}
          </Text>
        </View>

        {history.isPending ? <ActivityIndicator color={accent} style={{ marginTop: 32 }} /> : null}
        {history.isError ? (
          <View style={[styles.stateCard, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[styles.cardTitle, { color: p.textStrong }]}>Could not load your scans</Text>
            <Pressable accessibilityRole="button" onPress={() => void history.refetch()} style={[styles.primary, { backgroundColor: accent }]}>
              <Text style={[styles.primaryText, { color: onAccent }]}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {history.isSuccess && items.length === 0 ? (
          <View style={[styles.stateCard, { backgroundColor: p.card, borderColor: p.border }]}>
            <View style={[styles.emptyIconTile, { backgroundColor: mintBadge }]}>
              <Ionicons name={icon} size={24} color={accent} />
            </View>
            <Text style={[styles.cardTitle, { color: p.textStrong }]}>
              {kind === 'fridge' ? 'No fridge scans yet' : 'No meal scans yet'}
            </Text>
            <Text style={[styles.cardText, { color: p.muted, textAlign: 'center' }]}>
              {kind === 'fridge'
                ? 'Scan your fridge and the answer is kept here, so you can come back to the meals it suggested.'
                : 'Scan a meal and the answer is kept here.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(isTrackerHistory ? ('/(app)/calorie-tracker' as Href) : ROUTES[kind])}
              style={[styles.primary, { backgroundColor: accent }]}>
              <Text style={[styles.primaryText, { color: onAccent }]}>
                {kind === 'fridge' ? 'Scan my fridge' : 'Log a meal'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {groups.map((group) => {
          const totalKcal =
            kind === 'meal'
              ? Math.round(group.items.reduce((sum, item) => sum + (item.result as MealScanResult).total.calories, 0))
              : 0;
          return (
            <View key={group.label} style={styles.group}>
              <View style={styles.groupHead}>
                <Text style={[styles.groupTitle, { color: p.textStrong }]}>{group.label}</Text>
                {kind === 'meal' ? (
                  <View style={[styles.groupBadge, { backgroundColor: mintBadge }]}>
                    <Text style={[styles.groupBadgeText, { color: accent }]}>
                      {totalKcal.toLocaleString()} kcal · {group.items.length} {group.items.length === 1 ? 'meal' : 'meals'}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={[styles.dayCard, { backgroundColor: p.card, borderColor: p.border }]}>
                {group.items.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.rowWrap,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, paddingTop: 10 },
                    ]}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push({ pathname: '/(app)/food-scan/[id]', params: { id: item.id } } as Href)}
                      style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.78 : 1 }]}>
                      {kind === 'meal' ? (
                        <MealPhoto id={item.id} hasPhoto={item.has_photo} badgeBg={mintBadge} accent={accent} />
                      ) : (
                        <View style={[styles.iconBox, { backgroundColor: mintBadge }]}>
                          <Ionicons name={icon} size={20} color={accent} />
                        </View>
                      )}
                      <View style={styles.rowText}>
                        {kind === 'fridge' ? (
                          <FridgeSummary result={item.result as FridgeScanResult} time={timeLabel(item.created_at)} />
                        ) : (
                          <MealSummary result={item.result as MealScanResult} time={timeLabel(item.created_at)} />
                        )}
                      </View>
                      {kind === 'meal' ? (
                        <Text style={[styles.rowKcal, { color: p.textStrong }]}>
                          {Math.round((item.result as MealScanResult).total.calories)} kcal
                        </Text>
                      ) : null}
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete scan"
                      hitSlop={8}
                      onPress={() => setDeleting(item)}
                      style={styles.trashBtn}>
                      <Ionicons name="trash-outline" size={16} color={p.muted} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          );
        })}

        {history.isFetchingNextPage ? <ActivityIndicator color={accent} style={{ marginVertical: 16 }} /> : null}
      </ScrollView>

      {isTrackerHistory ? (
        <AnimatedDock
          left={dockLeft}
          right={dockRight}
          activeIndex={2}
          centerLabel="Log a meal"
          centerIcon={<Ionicons name="add" size={28} color={onAccent} />}
          onCenterPress={() => {
            tapConfirm();
            router.replace({ pathname: '/(app)/calorie-tracker', params: { home: 'true' } } as Href);
          }}
          bottomInset={insets.bottom}
          colors={{
            accent,
            inactive: p.muted,
            fabBg: accent,
            surface: p.card,
            border: p.border,
          }}
        />
      ) : null}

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

// The photo of a meal scan in the list, or a mint bowl icon tile when no photo is present.
function MealPhoto({ id, hasPhoto, badgeBg, accent }: { id: string; hasPhoto: boolean; badgeBg: string; accent: string }) {
  const photo = useFoodScanPhoto(id, hasPhoto);
  if (photo.data) return <Image source={{ uri: photo.data }} style={styles.photo} accessibilityIgnoresInvertColors />;
  return (
    <View style={[styles.iconBox, { backgroundColor: badgeBg }]}>
      <Ionicons name="restaurant-outline" size={19} color={accent} />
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
      <Text numberOfLines={1} style={[styles.cardTitle, { color: p.textStrong }]}>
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
      <Text numberOfLines={1} style={[styles.cardTitle, { color: p.textStrong }]}>
        {result.dish_name}
      </Text>
      <Text numberOfLines={1} style={[styles.cardText, { color: p.muted }]}>
        {time} · {result.total.protein_g} g protein
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 10,
  },
  backTile: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  spacer: { width: 36 },
  headerTitle: { fontFamily: Font.semibold, fontSize: 17, lineHeight: 23 },
  body: { paddingHorizontal: 22, paddingTop: 4, gap: 16 },
  intro: { gap: 4 },
  eyebrow: { fontFamily: Font.bold, fontSize: 11, lineHeight: 15, letterSpacing: 1 },
  pageTitle: { fontFamily: Font.bold, fontSize: 31, lineHeight: 36, letterSpacing: -0.9 },
  pageSubtitle: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19 },
  group: { gap: 10 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  groupTitle: { fontFamily: Font.bold, fontSize: 18, lineHeight: 24 },
  groupBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 30 },
  groupBadgeText: { fontFamily: Font.semibold, fontSize: 11, lineHeight: 15 },
  dayCard: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  iconBox: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 38, height: 38, borderRadius: 12 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowKcal: { fontFamily: Font.semibold, fontSize: 13, lineHeight: 18 },
  trashBtn: { padding: 4 },
  cardTitle: { fontFamily: Font.semibold, fontSize: 14, lineHeight: 19 },
  cardText: { fontFamily: Font.regular, fontSize: 12, lineHeight: 16 },
  stateCard: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 20, padding: 20, marginTop: 12 },
  emptyIconTile: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primary: { height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, alignSelf: 'stretch', marginTop: 4 },
  primaryText: { fontFamily: Font.semibold, fontSize: 15 },
});
