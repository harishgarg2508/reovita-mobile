import { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@shared/ui/button';
import { ReovitaLeafLogo } from '@shared/ui/logo';
import { Gap, Radius, Type, usePalette, type Palette } from '@shared/ui/theme';

interface ServerUnreachableScreenProps {
  // Asks the server again. The button shows a spinner until it settles.
  onRetry: () => Promise<unknown>;
  retrying: boolean;
}

// Shown in place of the screens when the server cannot be reached. It says what happened and what to do; it does not send the person to consent.
export function ServerUnreachableScreen({ onRetry, retrying }: ServerUnreachableScreenProps) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(p), [p]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + Gap.group, paddingBottom: insets.bottom + Gap.group }]}>
      <View style={styles.mark}>
        <ReovitaLeafLogo size={56} showWordmark={false} showTagline={false} />
      </View>

      <View style={styles.copy}>
        <Text style={styles.title} accessibilityRole="header">
          Can’t reach REOVITA
        </Text>
        <Text style={styles.body}>
          The server isn’t responding. Check your internet connection, then try again.
        </Text>
      </View>

      <View style={styles.actions}>
        {/* On the web, Try again reloads the whole page, so the app starts again from a clean state. */}
        <Button
          label="Try again"
          onPress={() => (Platform.OS === 'web' ? window.location.reload() : void onRetry())}
          loading={retrying}
          accessibilityLabel="Try again"
        />
      </View>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: p.bg, paddingHorizontal: Gap.group, justifyContent: 'center', gap: Gap.group },
    mark: { alignSelf: 'center', width: 96, height: 96, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface },
    copy: { gap: Gap.inner, alignItems: 'center' },
    title: { ...Type.title, color: p.textStrong, textAlign: 'center' },
    body: { ...Type.body, color: p.muted, textAlign: 'center' },
    actions: { gap: Gap.inner },
  });
}
