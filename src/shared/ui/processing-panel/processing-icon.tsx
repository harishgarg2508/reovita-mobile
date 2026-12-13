import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { USE_NATIVE_DRIVER } from '@shared/lib';

const GREEN = '#1F6F3F';

// The animated processing badge: a document with a scan line sweeping down it, and a clock that keeps turning.
// Used wherever a report or result is being read.
export function ProcessingIcon({ size = 160 }: { size?: number }) {
  const [spin] = useState(() => new Animated.Value(0));
  const [scan] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }),
    );
    const scanLoop = Animated.loop(
      Animated.timing(scan, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
    );
    spinLoop.start();
    scanLoop.start();
    return () => {
      spinLoop.stop();
      scanLoop.stop();
    };
  }, [spin, scan]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scanY = scan.interpolate({ inputRange: [0, 1], outputRange: [-44, 44] });
  const scanOpacity = scan.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 1, 1, 0] });
  const styles = useMemo(() => makeStyles(size), [size]);

  return (
    <View style={styles.circle}>
      <View style={styles.docClip}>
        <Ionicons name="document-text-outline" size={size * 0.4} color={GREEN} />
        <Animated.View style={[styles.scanLine, { opacity: scanOpacity, transform: [{ translateY: scanY }] }]} />
      </View>
      <Animated.View style={[styles.clockBadge, { transform: [{ rotate }] }]}>
        <Ionicons name="time-outline" size={size * 0.14} color={GREEN} />
      </Animated.View>
    </View>
  );
}

function makeStyles(size: number) {
  return StyleSheet.create({
    circle: {
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: '#F4EFFE',
      alignItems: 'center',
      justifyContent: 'center',
    },
    docClip: { width: size * 0.5, height: size * 0.6, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    scanLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 3,
      backgroundColor: '#84CC16',
      shadowColor: '#84CC16',
      shadowOpacity: 0.9,
      shadowRadius: 6,
    },
    clockBadge: {
      position: 'absolute',
      right: size * 0.16,
      bottom: size * 0.16,
      width: size * 0.28,
      height: size * 0.28,
      borderRadius: size * 0.14,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
