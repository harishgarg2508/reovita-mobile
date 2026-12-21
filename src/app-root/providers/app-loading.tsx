import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

// Shown while the app starts (fonts, sign-in check) instead of a blank screen. Stays simple: no providers are needed.
export function AppLoading() {
  return (
    <View style={styles.wrap} accessibilityLabel="Loading">
      <Text style={styles.brand}>Reovita</Text>
      <ActivityIndicator size="large" color="#1F6F3F" style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  brand: { fontSize: 26, fontWeight: '800', color: '#14302A' },
  spinner: { marginTop: 18 },
});
