import { ActivityIndicator, StyleSheet, View } from 'react-native';

// Shown while the app starts (fonts, sign-in check) instead of a blank screen. Stays simple: no providers are needed.
export function AppLoading() {
  return (
    <View style={styles.wrap} accessibilityLabel="Loading">
      <ActivityIndicator size="large" color="#1F6F3F" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F1E7' },
});
