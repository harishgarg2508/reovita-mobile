import { useRouter } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';

import { usePalette } from '@shared/ui/theme';

const SPROUT = require('../shared/assets/images/reovita-sprout.png');

// Shown for any address that is not a screen. Offers a way back to the dashboard.
export default function NotFoundScreen() {
  const p = usePalette();
  const router = useRouter();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: p.bg, gap: 12 }}>
      <Image source={SPROUT} style={{ width: 96, height: 96 }} resizeMode="contain" accessibilityIgnoresInvertColors />
      <Text style={{ fontSize: 22, fontWeight: '700', color: p.textStrong, textAlign: 'center' }}>You're lost</Text>
      <Text style={{ fontSize: 15, color: p.muted, textAlign: 'center' }}>This page doesn't exist.</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/(app)/(tabs)/dashboard' as never)}
        style={{ marginTop: 12, height: 46, paddingHorizontal: 24, borderRadius: 999, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>Go back to dashboard</Text>
      </Pressable>
    </View>
  );
}
