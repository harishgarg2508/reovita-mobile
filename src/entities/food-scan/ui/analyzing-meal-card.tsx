import { Image } from 'expo-image';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@shared/ui/theme';

// A meal that is still being analysed. It shows the photo with a spinning ring (the job gives no percentage, so none is shown), and grey bars where the details will be.
// When the scan is ready the real meal replaces this card.
export function AnalyzingMealCard({ photoUri }: { photoUri?: string }) {
  const p = usePalette();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Analyzing your meal" style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
      <View style={[styles.thumb, { backgroundColor: p.border }]}>
        {photoUri ? <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <View style={styles.scrim}>
          <ActivityIndicator color="#FFFFFF" />
        </View>
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, { color: p.text }]}>Analyzing food…</Text>
        <View style={[styles.bar, { backgroundColor: p.border, width: '90%' }]} />
        <View style={[styles.bar, { backgroundColor: p.border, width: '60%' }]} />
        <Text style={[styles.hint, { color: p.muted }]}>Your meal will appear here when it is ready.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  thumb: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 8 },
  title: { fontSize: 15, fontWeight: '700' },
  bar: { height: 8, borderRadius: 4 },
  hint: { fontSize: 12.5, lineHeight: 17 },
});
