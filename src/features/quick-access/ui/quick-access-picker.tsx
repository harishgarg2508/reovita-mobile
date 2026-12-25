import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { LayoutAnimation, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import DraggableFlatList, { type RenderItemParams } from 'react-native-draggable-flatlist';

import { Type, usePalette, type Palette } from '@shared/ui/theme';

import {
  DEFAULT_QUICK_ACCESS,
  QUICK_ACCESS_ITEMS,
  QUICK_ACCESS_LIMIT,
  quickAccessItem,
  type QuickAccessItem,
} from '../model/quick-access-items';
import {
  addQuickAccess,
  removeQuickAccess,
  resetQuickAccess,
  setQuickAccessOrder,
  useQuickAccess,
} from '../model/quick-access-store';

// Slides the list below when a tile is added, removed or reset.
const animateChange = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

// Height of one showing row.
const ROW_HEIGHT = 64;
// How long a finger must rest on a tile before it lifts for dragging.
const LONG_PRESS_MS = 350;

// Shown inline on the Metrics and tools screen. At most QUICK_ACCESS_LIMIT tiles can be chosen at one time.
export function QuickAccessPicker({
  familyView,
  offline,
  onReorderChange,
  onReset,
}: {
  familyView: boolean;
  offline: boolean;
  onReorderChange?: (reordering: boolean) => void;
  onReset?: () => void;
}) {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const selected = useQuickAccess();
  const full = selected.length >= QUICK_ACCESS_LIMIT;

  // Only the tiles this account can see right now are offered.
  const offered = QUICK_ACCESS_ITEMS.filter((item) => !(familyView && item.hideWhenFamily) && !(offline && item.hideWhenOffline));
  const showing = selected.map((id) => quickAccessItem(id)).filter((item): item is QuickAccessItem => !!item);
  const canAdd = offered.filter((item) => !selected.includes(item.id));
  const isDefault = selected.length === DEFAULT_QUICK_ACCESS.length && DEFAULT_QUICK_ACCESS.every((id, index) => selected[index] === id);

  // A long press on the tile lifts it; the list handles the drag and the slide of the other tiles.
  // The remove control sits beside the long-press area, so no button is nested inside another.
  const renderShowing = ({ item, drag, isActive }: RenderItemParams<QuickAccessItem>) => (
    <View style={[styles.row, styles.showingRow, isActive && styles.lifted]}>
      <Pressable
        onLongPress={drag}
        delayLongPress={LONG_PRESS_MS}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. Long press and drag to reorder`}
        style={styles.grip}>
        <View style={styles.rowIcon}>
          <Ionicons name={item.icon} size={18} color={p.accent} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{item.title}</Text>
          <Text style={styles.rowSub}>{item.subtitle}</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.title} from quick access`}
        hitSlop={10}
        onPress={() => {
          animateChange();
          removeQuickAccess(item.id);
        }}
        style={styles.action}>
        <Ionicons name="remove-circle-outline" size={24} color={p.red} />
      </Pressable>
    </View>
  );

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Quick access</Text>
      <Text style={styles.body}>
        {selected.length} of {QUICK_ACCESS_LIMIT} selected. Select exactly {QUICK_ACCESS_LIMIT} to finish. You can show up to {QUICK_ACCESS_LIMIT} at one time.
      </Text>

      <Text style={styles.section}>Showing</Text>
      {showing.length > 1 ? <Text style={styles.hint}>Long press a tile, then drag it to change its order.</Text> : null}
      {showing.length === 0 ? <Text style={styles.body}>Nothing is showing. Add a tile below.</Text> : null}
      <DraggableFlatList
        data={showing}
        keyExtractor={(item) => item.id}
        renderItem={renderShowing}
        scrollEnabled={false}
        onDragBegin={() => onReorderChange?.(true)}
        onDragEnd={({ data }) => {
          onReorderChange?.(false);
          setQuickAccessOrder(data.map((item) => item.id));
        }}
      />
      {Array.from({ length: QUICK_ACCESS_LIMIT - showing.length }, (_, slot) => (
        <EmptySlot key={`empty-${slot}`} styles={styles} />
      ))}

      <Text style={styles.section}>Can be added</Text>
      {full ? <Text style={styles.body}>{QUICK_ACCESS_LIMIT} tiles are showing. Remove one to add another.</Text> : null}
      {canAdd.map((item) => (
        <View key={item.id} style={[styles.row, full && styles.rowDisabled]}>
          <View style={styles.rowIcon}>
            <Ionicons name={item.icon} size={18} color={p.muted} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            <Text style={styles.rowSub}>{item.subtitle}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add ${item.title} to quick access`}
            accessibilityState={{ disabled: full }}
            disabled={full}
            hitSlop={10}
            onPress={() => {
              animateChange();
              addQuickAccess(item.id);
            }}
            style={styles.action}>
            <Ionicons name="add-circle-outline" size={24} color={full ? p.muted : p.accent} />
          </Pressable>
        </View>
      ))}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reset quick access to the default tiles"
        accessibilityState={{ disabled: isDefault }}
        disabled={isDefault}
        onPress={() => {
          animateChange();
          resetQuickAccess();
          // Back to the default tiles, so the edit closes.
          onReset?.();
        }}
        style={[styles.reset, isDefault && styles.rowDisabled]}>
        <Text style={[styles.resetText, { color: p.accent }]}>Reset to default</Text>
      </Pressable>
    </View>
  );
}

// A free space in the showing list. It fades in and pulses until a tile fills it.
function EmptySlot({ styles }: { styles: ReturnType<typeof makeStyles> }) {
  const [pulse] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View style={[styles.emptySlot, { opacity: pulse }]}>
      <Text style={styles.emptyText}>Free space. Add a tile below.</Text>
    </Animated.View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    wrap: { gap: 6 },
    title: { ...Type.heading, color: p.text },
    body: { ...Type.small, color: p.muted },
    hint: { ...Type.small, color: p.muted, fontStyle: 'italic' },
    section: { ...Type.label, color: p.muted, marginTop: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    grip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: ROW_HEIGHT },
    showingRow: { height: ROW_HEIGHT, borderRadius: 16, borderWidth: 1, borderColor: p.border, backgroundColor: p.card, paddingHorizontal: 12, marginVertical: 5 },
    lifted: { backgroundColor: p.card, borderColor: p.accent, borderWidth: 1.5, elevation: 6, shadowColor: '#1B152B', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
    emptySlot: { height: ROW_HEIGHT, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: p.border, backgroundColor: p.accentSoft, justifyContent: 'center', paddingHorizontal: 12, marginVertical: 2 },
    emptyText: { ...Type.small, color: p.muted },
    rowDisabled: { opacity: 0.5 },
    rowIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: p.accentSoft },
    rowText: { flex: 1 },
    rowTitle: { ...Type.bodyStrong, color: p.text },
    rowSub: { ...Type.small, color: p.muted },
    action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    reset: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 6 },
    resetText: { ...Type.bodyStrong },
  });
}
