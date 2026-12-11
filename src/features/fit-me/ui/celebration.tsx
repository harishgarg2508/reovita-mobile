import { createAudioPlayer } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';

import { USE_NATIVE_DRIVER } from '@shared/lib';

const CONFETTI_SOUND = require('../../../../assets/confetti-sound/confetti-burst.mp3');
const APPLAUSE_SOUND = require('../../../../assets/confetti-sound/applause.mp3');

// The clap and applause for a finished day or workout: the confetti sound first; when it ends, the applause plays for one second.
export function playCelebrationSound(): void {
  const sound = createAudioPlayer(CONFETTI_SOUND);
  sound.addListener('playbackStatusUpdate', (status) => {
    if (!status.didJustFinish) return;
    sound.remove();
    const applause = createAudioPlayer(APPLAUSE_SOUND);
    applause.play();
    setTimeout(() => applause.remove(), 1000);
  });
  sound.play();
  // A safety stop, in case the end of the clip is never reported.
  setTimeout(() => sound.remove(), 8000);
}

const COLORS = ['#F54B64', '#16A34A', '#2563EB', '#F59E0B', '#7C3AED', '#14B8A6'];
const PIECES = 42;
const RISE = 550;
const FALL = 2100;

// A fixed pseudo-random number for a piece, so every burst has the same shape and the render stays pure.
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function makePieces() {
  return Array.from({ length: PIECES }, (_, i) => ({
    x: new Animated.Value(0),
    y: new Animated.Value(0),
    spin: new Animated.Value(0),
    fade: new Animated.Value(1),
    color: COLORS[i % COLORS.length],
    dx: (noise(i * 3 + 1) - 0.5) * 320,
    rise: -(160 + noise(i * 3 + 2) * 240),
    turn: (noise(i * 3 + 3) - 0.5) * 720,
    size: 7 + noise(i + 40) * 6,
    round: i % 3 === 0,
  }));
}

// A burst of confetti over the screen, for finishing every exercise of the day. A new burstId starts a new burst; it clears itself.
export function Celebration({ burstId, withSound = false }: { burstId: number; withSound?: boolean }) {
  // Each burst is a fresh mount (the parent keys it by burstId), so it starts visible and clears itself.
  const [active, setActive] = useState(true);
  const [pieces] = useState(makePieces);

  // The sound is started when the burst is mounted, only where the screen asks for it.
  useEffect(() => {
    if (withSound) playCelebrationSound();
  }, [withSound]);

  useEffect(() => {
    const runs = pieces.map((piece) => {
      piece.x.setValue(0);
      piece.y.setValue(0);
      piece.spin.setValue(0);
      piece.fade.setValue(1);
      return Animated.parallel([
        Animated.timing(piece.x, { toValue: piece.dx, duration: RISE + FALL, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.sequence([
          Animated.timing(piece.y, { toValue: piece.rise, duration: RISE, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(piece.y, { toValue: 520, duration: FALL, easing: Easing.in(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
        ]),
        Animated.timing(piece.spin, { toValue: piece.turn, duration: RISE + FALL, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(piece.fade, { toValue: 0, duration: FALL, delay: RISE, useNativeDriver: USE_NATIVE_DRIVER }),
      ]);
    });
    Animated.parallel(runs).start();
    const timer = setTimeout(() => setActive(false), RISE + FALL + 200);
    return () => clearTimeout(timer);
  }, [pieces]);

  if (!active) return null;
  const { width, height } = Dimensions.get('window');
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.layer]}>
      {pieces.map((piece, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: width / 2 - piece.size / 2,
            top: height * 0.4,
            width: piece.size,
            height: piece.size * 0.6,
            borderRadius: piece.round ? piece.size / 2 : 2,
            backgroundColor: piece.color,
            opacity: piece.fade,
            transform: [
              { translateX: piece.x },
              { translateY: piece.y },
              { rotate: piece.spin.interpolate({ inputRange: [-720, 720], outputRange: ['-720deg', '720deg'] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { zIndex: 50 },
});
