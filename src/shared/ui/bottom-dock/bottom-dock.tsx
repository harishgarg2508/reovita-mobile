import { svgDataUri } from '@shared/lib';
import { USE_NATIVE_DRIVER } from '@shared/lib';
import type React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image as ExpoImage } from 'expo-image';
import { useRouter, type Tabs } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import Svg, { Path } from 'react-native-svg';
import { BlurView } from 'expo-blur';
import {
  Animated,
  Dimensions,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { tapConfirm, tapSelection } from '@shared/lib';
import { useResolvedScheme } from '@shared/ui/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
type TabRoute = BottomTabBarProps['state']['routes'][number];

const CREST_SVG = `<svg viewBox="0 0 104 28" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M 0 20 C 24 20 30 3 52 3 C 74 3 80 20 104 20 L 104 28 L 0 28 Z" fill="#FFFFFF" fill-opacity="0.8" />
  <path d="M 0 20 C 24 20 30 3 52 3 C 74 3 80 20 104 20" stroke="#EDE8F5" stroke-width="1.2" fill="none" />
</svg>`;
const CREST_SVG_DARK = `<svg viewBox="0 0 104 28" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M 0 20 C 24 20 30 3 52 3 C 74 3 80 20 104 20 L 104 28 L 0 28 Z" fill="#FFFFFF" fill-opacity="0.16" />
  <path d="M 0 20 C 24 20 30 3 52 3 C 74 3 80 20 104 20" stroke="#FFFFFF" stroke-opacity="0.30" stroke-width="1.2" fill="none" />
</svg>`;

const CREST_URI = svgDataUri(CREST_SVG);
const CREST_URI_DARK = svgDataUri(CREST_SVG_DARK);

const INDICATOR_WIDTH = 26;
const INITIAL_DOCK_WIDTH = Dimensions.get('window').width - 28;

interface TabMeta {
  label: string;
  renderIcon: (color: string, focused: boolean) => React.ReactNode;
}

const TAB_META: Record<string, TabMeta> = {
  dashboard: {
    label: 'Home',
    renderIcon: (color) => <Ionicons name="home" size={22} color={color} />,
  },
  medications: {
    label: 'Insights',
    renderIcon: (color) => (
      <View style={styles.insightsIconWrap}>
        <View style={[styles.insightsBar, { height: 11, backgroundColor: color }]} />
        <View style={[styles.insightsBar, { height: 17, backgroundColor: color }]} />
        <View style={[styles.insightsBar, { height: 12, backgroundColor: color }]} />
      </View>
    ),
  },
  records: {
    label: 'Records',
    renderIcon: (color) => <Ionicons name="calendar-outline" size={21} color={color} />,
  },
  settings: {
    label: 'Profile',
    renderIcon: (color) => <Ionicons name="person-outline" size={21} color={color} />,
  },
};

/**
 * Calculates the exact center X position for tab at logical index (0..3) within dockSurface.
 */
function getTabCenterX(index: number, dockWidth: number, centerGap = 58): number {
  const paddingLeft = 6;
  const availableWidth = Math.max(0, dockWidth - 12 - centerGap);
  const tabWidth = availableWidth / 4;

  if (index === 0) return paddingLeft + tabWidth * 0.5;
  if (index === 1) return paddingLeft + tabWidth * 1.5;
  if (index === 2) return paddingLeft + tabWidth * 2 + centerGap + tabWidth * 0.5;
  return paddingLeft + tabWidth * 2 + centerGap + tabWidth * 1.5;
}

// Optional colour overrides so a feature screen can keep its own palette while sharing the dock geometry.
export interface DockColors {
  accent?: string;
  inactive?: string;
  fabBg?: string;
  surface?: string;
  border?: string;
}

function makeCrestUri(fill: string, stroke: string): string {
  return svgDataUri(`<svg viewBox="0 0 104 28" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M 0 20 C 24 20 30 3 52 3 C 74 3 80 20 104 20 L 104 28 L 0 28 Z" fill="${fill}" />
  <path d="M 0 20 C 24 20 30 3 52 3 C 74 3 80 20 104 20" stroke="${stroke}" stroke-width="1.2" fill="none" />
</svg>`);
}

// One item of a dock.
export interface DockItem {
  key: string;
  label: string;
  accessibilityLabel?: string;
  renderIcon: (color: string, focused: boolean) => React.ReactNode;
  focused: boolean;
  onPress: () => void;
  // A number shown in a small red heart badge above the icon (new kudos, for example). Nothing when it is 0 or missing.
  badge?: number;
  // A plain action and not a tab: drawn in the quiet purple of the QR item, with no lift and no focus colour.
  plain?: boolean;
}

/**
 * Animated individual tab item with subtle lift & spring scale pop on select.
 */
function AnimatedTabItem({ item, colors, flat = false }: { item: DockItem; colors?: DockColors; flat?: boolean }) {
  const isFocused = item.focused;
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [liftAnim] = useState(() => new Animated.Value(isFocused ? -2.5 : 0));

  useEffect(() => {
    if (isFocused) {
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 1.15,
            duration: 120,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            friction: 4,
            tension: 100,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        Animated.spring(liftAnim, {
          toValue: -2.5,
          friction: 6,
          tension: 80,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 5,
          tension: 100,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(liftAnim, {
          toValue: 0,
          friction: 6,
          tension: 80,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    }
  }, [isFocused, scaleAnim, liftAnim]);

  // The bar is frosted glass over the page, so its items are light whatever the page theme.
  const dark = true;
  const accentColor = colors?.accent ?? (dark ? '#6FD08C' : '#1F6F3F');
  const inactiveColor = colors?.inactive ?? (dark ? '#9CA3AF' : '#8E8B99');
  const color = isFocused ? accentColor : inactiveColor;

  // The flat main bar: an icon on a soft green pill when active, dark ink otherwise, with the label beneath.
  if (flat) {
    const flatInk = dark ? '#C9D1CD' : '#3C4650';
    const ink = isFocused ? (dark ? '#6FD08C' : '#226B4B') : flatInk;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={item.accessibilityLabel ?? item.label}
        onPress={item.onPress}
        style={styles.flatBtn}>
        <View style={[styles.flatPill, isFocused ? { backgroundColor: dark ? 'rgba(111, 208, 140, 0.32)' : '#E1F2E8' } : null]}>
          {item.renderIcon(ink, isFocused)}
        </View>
        <Text style={[styles.flatLabel, { color: ink }, isFocused ? styles.flatLabelActive : null]}>{item.label}</Text>
      </Pressable>
    );
  }

  if (item.plain) {
    return (
      // Same structure as a tab (icon box, label, underline slot), so the icon and the label sit on the same lines as the others.
      <Pressable accessibilityRole="button" accessibilityLabel={item.accessibilityLabel ?? item.label} onPress={item.onPress} style={styles.tabBtn}>
        <View style={styles.tabIconWrap}>{item.renderIcon('#9185AA', false)}</View>
        <Text style={[styles.tabLabel, { color: '#9185AA' }]}>{item.label}</Text>
        <View style={styles.indicatorSpacer} />
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={item.accessibilityLabel ?? item.label}
      onPress={item.onPress}
      style={styles.tabBtn}>
      <Animated.View
        style={[
          styles.tabIconWrap,
          {
            transform: [{ translateY: liftAnim }, { scale: scaleAnim }],
          },
        ]}>
        {item.renderIcon(color, isFocused)}
        {item.badge && item.badge > 0 ? (
          <View accessibilityLabel={`${item.badge} new`} style={styles.badge}>
            <Ionicons name="heart" size={10} color="#FFFFFF" />
            <Text style={styles.badgeText}>{item.badge > 9 ? '9+' : item.badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Text
        style={[
          styles.tabLabel,
          { color },
          isFocused ? styles.tabLabelActive : null,
        ]}>
        {item.label}
      </Text>
      <View style={[styles.indicatorSpacer, isFocused ? { backgroundColor: accentColor } : null]} />
    </Pressable>
  );
}

/**
 * Reovita Floating Bottom Dock, drawn from a list of items. The main tab bar and the social dock both use it, so they share one look and
 * one set of animations:
 * - Fluid sliding & stretching active underline indicator that shifts horizontally across the four slots
 * - Active tab icon spring lift and bounce
 * - Center FAB: green circle with a white icon and spring press response, on the crest that swells above the dock
 * - Two items on each side of the centre button. `activeIndex` is the slot of the active item (0 and 1 left, 2 and 3 right), or -1 for none.
 */
export function AnimatedDock({
  left,
  right,
  activeIndex,
  centerLabel,
  centerIcon,
  onCenterPress,
  centerHidden = false,
  bottomInset = 0,
  colors,
}: {
  left: DockItem[];
  right: DockItem[];
  activeIndex: number;
  centerLabel: string;
  centerIcon: React.ReactNode;
  onCenterPress: () => void;
  // true: the centre button is not shown (for example when a day can not be logged to).
  centerHidden?: boolean;
  bottomInset?: number;
  colors?: DockColors;
}) {
  // The dock is always the dark glass bar, whatever the page theme.
  const dockDark = true;
  const crestUri =
    colors?.surface || colors?.border
      ? makeCrestUri(colors?.surface ?? (dockDark ? '#181B20' : '#FFFFFF'), colors?.border ?? (dockDark ? '#2A2E37' : '#EDE8F5'))
      : dockDark
        ? CREST_URI_DARK
        : CREST_URI;
  // Lift the dock above the phone's bottom bar or gesture area. Take the larger of the given inset and the live one.
  const liveInsets = useSafeAreaInsets();
  const bottom = Math.max(bottomInset, liveInsets.bottom);
  const [dockWidth, setDockWidth] = useState(INITIAL_DOCK_WIDTH);
  const slot = Math.max(activeIndex, 0);
  // With no centre button, the four tabs share the whole width, so no gap is kept for it.
  const centerGap = centerHidden ? 0 : 58;

  // Sliding active indicator values held in state per React 19 guidelines
  const [indicatorX] = useState(() => new Animated.Value(getTabCenterX(slot, INITIAL_DOCK_WIDTH) - INDICATOR_WIDTH / 2));
  const [indicatorScaleX] = useState(() => new Animated.Value(1));
  const isInitialMountRef = useRef(true);

  // Center FAB tactile spring scale
  const [fabScale] = useState(() => new Animated.Value(1));

  // Fluid sliding animation whenever active tab or dock width changes
  useEffect(() => {
    const targetX = getTabCenterX(slot, dockWidth, centerGap) - INDICATOR_WIDTH / 2;

    if (!isInitialMountRef.current) {
      Animated.parallel([
        Animated.sequence([
          Animated.timing(indicatorScaleX, {
            toValue: 1.35,
            duration: 110,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.spring(indicatorScaleX, {
            toValue: 1,
            friction: 5,
            tension: 90,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        Animated.spring(indicatorX, {
          toValue: targetX,
          friction: 7,
          tension: 70,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    } else {
      isInitialMountRef.current = false;
      indicatorX.setValue(targetX);
    }
  }, [slot, dockWidth, centerGap, indicatorX, indicatorScaleX]);

  const handleFabPressIn = () => {
    Animated.spring(fabScale, {
      toValue: 0.9,
      friction: 5,
      tension: 140,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const handleFabPressOut = () => {
    Animated.spring(fabScale, {
      toValue: 1,
      friction: 4,
      tension: 100,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dockWrap,
        {
          bottom: Math.max(bottom, 12) + 4,
        },
      ]}>
      {/* Floating White Dock Surface */}
      <View
        style={[
          styles.dockSurface,
          dockDark ? styles.dockSurfaceDark : null,
          colors?.surface ? { backgroundColor: colors.surface } : null,
          colors?.border ? { borderColor: colors.border } : null,
        ]}
        onLayout={(e) => setDockWidth(e.nativeEvent.layout.width)}>
        {/* Center Crest SVG that swells upward */}
        {centerHidden ? null : (
          <View pointerEvents="none" style={styles.crestWrap}>
            <ExpoImage
              source={{ uri: crestUri }}
              style={styles.crestSvg}
              contentFit="contain"
            />
          </View>
        )}

        {/* Sliding & Stretching Active Indicator Pill */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingIndicator,
            colors?.accent ? { backgroundColor: colors.accent } : null,
            {
              opacity: activeIndex < 0 ? 0 : 1,
              transform: [
                { translateX: indicatorX },
                { scaleX: indicatorScaleX },
              ],
            },
          ]}
        />

        {/* Left side */}
        <View style={styles.halfTabs}>
          {left.map((item) => (
            <AnimatedTabItem key={item.key} item={item} colors={colors} />
          ))}
        </View>

        {/* Center spacing for the floating action button */}
        <View style={[styles.centerSpace, centerHidden ? { width: 0 } : null]} />

        {/* Right side */}
        <View style={styles.halfTabs}>
          {right.map((item) => (
            <AnimatedTabItem key={item.key} item={item} colors={colors} />
          ))}
        </View>
      </View>

      {/* Center Floating Action Button */}
      {centerHidden ? null : (
        <Animated.View
          style={[
            styles.fabWrap,
            {
              transform: [{ scale: fabScale }],
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={centerLabel}
            onPressIn={handleFabPressIn}
            onPressOut={handleFabPressOut}
            onPress={onCenterPress}
            style={[
              styles.fabBtn,
              colors?.fabBg ? { backgroundColor: colors.fabBg, shadowColor: colors.fabBg } : null,
            ]}>
            {centerIcon}
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

/**
 * A flat row of equal items: the main tab bar. A full-width white bar with rounded top corners.
 */
export function FlatDock({ items, bottomInset = 0 }: { items: DockItem[]; bottomInset?: number }) {
  // The dock is always the dark glass bar, whatever the page theme.
  const dockDark = true;
  const liveInsets = useSafeAreaInsets();
  const bottom = Math.max(bottomInset, liveInsets.bottom);
  return (
    <View pointerEvents="box-none" style={[styles.flatWrap]}>
      <View style={[styles.flatSurface, styles.flatSurfaceGlass, { paddingBottom: Math.max(bottom, 8), overflow: 'hidden' }]}>
        {/* Real background blur: whatever is behind the bar is softly blurred, with a light tint on top. */}
        <BlurView intensity={50} tint="default" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12, 30, 22, 0.10)' }]} />
        {items.map((item) => (
          <AnimatedTabItem key={item.key} item={item} flat />
        ))}
      </View>
    </View>
  );
}

/**
 * The main tab bar: Home, QR, Upload, Records, Profile, all in one row.
 */
export function BottomDock({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const router = useRouter();

  // Find routes by name to ensure stable placement regardless of route order
  const entryFor = (name: string): DockItem | null => {
    const route = state.routes.find((r: TabRoute) => r.name === name);
    if (!route) return null;
    const isFocused = state.routes[state.index]?.key === route.key;
    const meta = TAB_META[route.name] ?? {
      label: route.name,
      renderIcon: (color: string) => <Ionicons name="ellipse" size={18} color={color} />,
    };
    return {
      key: route.key,
      label: meta.label,
      renderIcon: meta.renderIcon,
      focused: isFocused,
      onPress: () => {
        const event = emitter.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        });

        if (!isFocused && !event.defaultPrevented) {
          tapSelection();
          navigateToTab(route.key);
        }
      },
    };
  };

  // The QR scan pushes the scan screen: it is not a tab.
  const qr: DockItem = {
    key: 'qr',
    label: 'QR',
    accessibilityLabel: 'Scan a QR code',
    renderIcon: (color: string) => <Ionicons name="qr-code-outline" size={21} color={color} />,
    focused: false,
    plain: true,
    onPress: () => {
      tapConfirm();
      router.push('/(app)/scan');
    },
  };

  // Upload a report: a plain action, drawn like the QR item so it lines up with the others.
  const upload: DockItem = {
    key: 'upload',
    label: 'Upload',
    accessibilityLabel: 'Upload a report',
    renderIcon: (color: string) => (
      <Svg width={21} height={17} viewBox="0 0 19.8588 15.8568" fill="none">
        <Path
          d="M4.14818 11.836C3.26412 11.8692 2.40311 11.5498 1.75454 10.9481C1.10598 10.3464 0.722998 9.51172 0.689846 8.62767C0.656694 7.74361 0.976089 6.8826 1.57777 6.23403C2.17945 5.58547 3.01412 5.20249 3.89818 5.16934C4.18481 3.96583 4.84666 2.88463 5.78808 2.08195C6.7295 1.27927 7.90175 0.796682 9.13543 0.703924C10.3691 0.611166 11.6003 0.913039 12.6512 1.56592C13.7021 2.21881 14.5181 3.18889 14.9815 4.336C15.9761 4.2255 16.9738 4.5146 17.7552 5.13972C18.5366 5.76485 19.0377 6.67477 19.1482 7.66934C19.2587 8.6639 18.9696 9.66162 18.3445 10.443C17.7193 11.2244 16.8094 11.7255 15.8148 11.836M9.98151 15.1693V6.00267M13.3148 9.336L9.98151 6.00267L6.64818 9.336"
          stroke={color}
          strokeWidth={1.375}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    ),
    focused: false,
    plain: true,
    onPress: () => {
      tapConfirm();
      router.push('/(app)/reports/upload');
    },
  };

  const items = [entryFor('dashboard'), qr, upload, entryFor('records'), entryFor('settings')].filter((i): i is DockItem => Boolean(i));
  return <FlatDock items={items} bottomInset={insets.bottom} />;
}

const styles = StyleSheet.create({
  dockWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 100,
  },
  dockSurfaceDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderColor: 'rgba(255, 255, 255, 0.30)',
    shadowColor: '#000',
    shadowOpacity: 0.4,
  },
  dockSurface: {
    width: '100%',
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderWidth: 1,
    borderColor: '#EDE8F5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    shadowColor: '#1B152B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 8,
    position: 'relative',
  },
  crestWrap: {
    position: 'absolute',
    top: -20,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  crestSvg: {
    width: 104,
    height: 28,
  },
  slidingIndicator: {
    position: 'absolute',
    left: 0,
    bottom: 4,
    width: INDICATOR_WIDTH,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#1F6F3F',
    zIndex: 5,
  },
  // The red badge above an icon, like a new-likes badge: a small heart and the number.
  badge: { position: 'absolute', top: -20, left: -4, minWidth: 34, height: 22, borderRadius: 8, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: '#FF3040' },
  badgeText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  uploadItem: { alignItems: 'center', justifyContent: 'center', gap: 3, flex: 1, height: '100%' },
  uploadLabel: { fontSize: 11, color: '#9185AA', fontWeight: '500' },
  halfTabs: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: '100%',
    zIndex: 2,
  },
  centerSpace: {
    width: 58,
    height: '100%',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    paddingTop: 6,
    paddingBottom: 4,
  },
  tabIconWrap: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: 'Poppins_500Medium',
    fontSize: 11,
    marginTop: 2,
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    fontFamily: 'Poppins_600SemiBold',
  },
  indicatorSpacer: {
    width: 26,
    height: 2.5,
    marginTop: 3,
  },
  fabWrap: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    zIndex: 10,
  },
  fabBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#1F6F3F',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1F6F3F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 12,
  },
  fabIcon: {
    width: 28,
    height: 26,
    tintColor: '#FFFFFF',
  },
  flatWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 100 },
  flatSurface: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    paddingTop: 10,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 8,
  },
  flatSurfaceDark: { backgroundColor: '#181B20' },
  flatSurfaceGlass: { backgroundColor: 'rgba(12, 30, 22, 0.86)', borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.10)' },
  flatBtn: { flex: 1, alignItems: 'center', gap: 4 },
  flatPill: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  flatLabel: { fontFamily: 'Poppins_500Medium', fontSize: 12 },
  flatLabelActive: { fontFamily: 'Poppins_600SemiBold' },
  insightsIconWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 20,
    gap: 3,
    justifyContent: 'center',
    paddingBottom: 1,
  },
  insightsBar: {
    width: 2.8,
    borderRadius: 1.5,
  },
});
