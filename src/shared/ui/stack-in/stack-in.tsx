import { useFocusEffect } from 'expo-router';
import { Children, Fragment, isValidElement, useCallback, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

import { USE_NATIVE_DRIVER } from '@shared/lib';

const STEP_MS = 140;
const DURATION_MS = 520;
const RISE_PX = 16;

// Fragments are opened up so each row, not the fragment, is what rises.
function flatten(children: ReactNode): ReactNode[] {
  const rows: ReactNode[] = [];
  Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === 'boolean') return;
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) rows.push(...flatten(child.props.children));
    else rows.push(child);
  });
  return rows;
}

function Row({ index, children }: { index: number; children: ReactNode }) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled) return;
      if (reduced) {
        progress.setValue(1);
        return;
      }
      Animated.timing(progress, {
        toValue: 1,
        duration: DURATION_MS,
        delay: index * STEP_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [index, progress]);

  return (
    <Animated.View style={{ opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [RISE_PX, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

// Stacks its rows in: each one fades in and rises a step after the one above it. It plays every time the screen comes into focus, so the stack always shows. With reduced motion the rows just appear.
export function StackIn({ children }: { children: ReactNode }) {
  // Changing this number remounts the rows, which restarts their animation.
  const [run, setRun] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setRun((n) => n + 1);
    }, []),
  );
  return (
    <>
      {flatten(children).map((child, index) => (
        <Row key={`${run}-${index}`} index={index}>
          {child}
        </Row>
      ))}
    </>
  );
}
