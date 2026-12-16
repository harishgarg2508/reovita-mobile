import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Animated, LayoutAnimation, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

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
  moveQuickAccess,
  removeQuickAccess,
  resetQuickAccess,
  useQuickAccess,
} from '../model/quick-access-store';

// Slides the list below when a tile is added, removed, moved or reset.
const animateChange = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

// Height of one showing row. Drag distance is converted to slots with this.
const ROW_HEIGHT = 64;
// How long a finger must rest on a tile before it lifts for dragging.
const LONG_PRESS_MS = 350;

type Drag = { from: number; to: number; dy: number };

const clampSlot = (value: number, total: number) => Math.min(total - 1, Math.max(0, value));

// Where a row sits while another tile is dragged: rows between the old and new slot slide one step.
function shiftFor(index: number, drag: Drag | null) {
  if (!drag || drag.from === index) return 0;
  if (drag.to > drag.from && index > drag.from && index <= drag.to) return -ROW_HEIGHT;
  if (drag.to < drag.from && index >= drag.to && index < drag.from) return ROW_HEIGHT;
  return 0;
}

// Shown inline on the Metrics and tools screen. At most QUICK_ACCESS_LIMIT tiles can be chosen at one time.
export function QuickAccessPicker({ familyView, offline, onReorderChange }: { familyView: boolean; offline: boolean; onReorderChange?: (reordering: boolean) => void }) {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const selected = useQuickAccess();
  const [drag, setDrag] = useState<Drag | null>(null);
  const full = selected.length >= QUICK_ACCESS_LIMIT;

  // Only the tiles this account can see right now are offered.
  const offered = QUICK_ACCESS_ITEMS.filter((item) => !(familyView && item.hideWhenFamily) && !(offline && item.hideWhenOffline));
  const showing = selected.map((id) => quickAccessItem(id)).filter((item): item is QuickAccessItem => !!item);
  const canAdd = offered.filter((item) => !selected.includes(item.id));
  const isDefault = selected.length === DEFAULT_QUICK_ACCESS.length && DEFAULT_QUICK_ACCESS.every((id, index) => selected[index] === id);

  const handleDragStart = (index: number) => {
    setDrag({ from: index, to: index, dy: 0 });
    onReorderChange?.(true);
  };

  const handleDragMove = (index: number, dy: number) =>
    setDrag((current) =>
      current && current.from === index
        ? { ...current, dy, to: clampSlot(index + Math.round(dy / ROW_HEIGHT), showing.length) }
        : current,
    );

  const handleDragEnd = (index: number, dy: number) => {
    const to = clampSlot(index + Math.round(dy / ROW_HEIGHT), showing.length);
    setDrag(null);
    onReorderChange?.(false);
    if (to !== index) {
      animateChange();
      moveQuickAccess(index, to);
    }
  };

  // While a tile is lifted, this overlay takes every touch, so the page cannot scroll under the finger.
  const overlay = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_event, gesture) => {
      if (drag) handleDragMove(drag.from, gesture.dy);
    },
    onPanResponderRelease: (_event, gesture) => {
      if (drag) handleDragEnd(drag.from, gesture.dy);
    },
    onPanResponderTerminate: (_event, gesture) => {
      if (drag) handleDragEnd(drag.from, gesture.dy);
    },
  });

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Quick access</Text>
      <Text style={styles.body}>
        {selected.length} of {QUICK_ACCESS_LIMIT} selected. Select exactly {QUICK_ACCESS_LIMIT} to finish. You can show up to {QUICK_ACCESS_LIMIT} at one time.
      </Text>

      <Text style={styles.section}>Showing</Text>
      {showing.length > 1 ? <Text style={styles.hint}>Long press a tile, then drag it to change its order.</Text> : null}
      {showing.length === 0 ? <Text style={styles.body}>Nothing is showing. Add a tile below.</Text> : null}
      <View>
      {showing.map((item, index) => (
        <ShowingRow
          key={item.id}
          item={item}
          index={index}
          styles={styles}
          iconColor={p.accent}
          cardColor={p.card}
          removeColor={p.red}
          isDragging={drag?.from === index}
          dy={drag?.from === index ? drag.dy : 0}
          shift={shiftFor(index, drag)}
          onDragStart={handleDragStart}
          onRemove={() => {
            animateChange();
            removeQuickAccess(item.id);
          }}
        />
      ))}
      {Array.from({ length: QUICK_ACCESS_LIMIT - showing.length }, (_, slot) => (
        <EmptySlot key={`empty-${slot}`} styles={styles} />
      ))}
      {drag ? <View style={[StyleSheet.absoluteFill, { zIndex: 10 }]} {...overlay.panHandlers} /> : null}
      </View>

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
        }}
        style={[styles.reset, isDefault && styles.rowDisabled]}>
        <Text style={[styles.resetText, { color: p.accent }]}>Reset to default</Text>
      </Pressable>
    </View>
  );
}

// One showing tile. Long press lifts it; dragging moves it and the tiles it passes slide aside.
function ShowingRow({
  item,
  index,
  styles,
  iconColor,
  cardColor,
  removeColor,
  isDragging,
  dy,
  shift,
  onDragStart,
  onRemove,
}: {
  item: QuickAccessItem;
  index: number;
  styles: ReturnType<typeof makeStyles>;
  iconColor: string;
  cardColor: string;
  removeColor: string;
  isDragging: boolean;
  dy: number;
  shift: number;
  onDragStart: (index: number) => void;
  onRemove: () => void;
}) {
  const [slide] = useState(() => new Animated.Value(0));

  // Neighbours glide to their new slot instead of jumping.
  useEffect(() => {
    const glide = Animated.timing(slide, { toValue: shift, duration: 180, useNativeDriver: true });
    glide.start();
    return () => glide.stop();
  }, [shift, slide]);

  return (
    <Animated.View
      style={[
        styles.row,
        styles.showingRow,
        {
          transform: [{ translateY: isDragging ? dy : slide }],
          zIndex: isDragging ? 5 : 0,
          elevation: isDragging ? 6 : 0,
          backgroundColor: isDragging ? cardColor : 'transparent',
        },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. Long press and drag to reorder`}
        delayLongPress={LONG_PRESS_MS}
        onLongPress={() => onDragStart(index)}
        style={styles.grip}>
        <View style={styles.rowIcon}>
          <Ionicons name={item.icon} size={18} color={iconColor} />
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
        onPress={onRemove}
        style={styles.action}>
        <Ionicons name="remove-circle-outline" size={24} color={removeColor} />
      </Pressable>
    </Animated.View>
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
    showingRow: { height: ROW_HEIGHT, borderRadius: 10, borderBottomWidth: 0, paddingHorizontal: 4 },
    grip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: ROW_HEIGHT },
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
