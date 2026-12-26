import '@app-root/styles/global.css';

import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/poppins';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePalette } from '@shared/ui/theme';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AppProviders } from '@app-root/providers/app-providers';
import { AppLoading } from '@app-root/providers/app-loading';
import { ReturnPathSync } from '@shared/ui/screen-back/return-path-sync';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthGuard } from '@app-root/providers/auth-guard';
import { OfflineBanner } from '@app-root/providers/offline-banner';
import { useIsOffline } from '@shared/lib/network-status';
import { ThemeBridge } from '@app-root/providers/theme-provider';
import { requestAppPermissions } from '@app-root/bootstrap/request-app-permissions';
import { installErrorGuards } from '@app-root/bootstrap/install-error-guards';

SplashScreen.preventAutoHideAsync();
installErrorGuards();

// Shown when a screen throws while rendering (for example a response with a missing field). Only that screen is
// replaced; the app stays running, and "Try again" renders the screen again.
export function ErrorBoundary({ retry }: { error: Error; retry: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FFFFFF' }}>
      <Text style={{ fontSize: 18, fontWeight: '700', color: '#1F1A2E', textAlign: 'center' }}>This screen could not be shown</Text>
      <Text style={{ fontSize: 14, color: '#5B5470', textAlign: 'center', marginTop: 8 }}>The rest of the app still works.</Text>
      <Pressable
        accessibilityRole="button"
        onPress={retry}
        style={{ marginTop: 20, height: 46, paddingHorizontal: 24, borderRadius: 14, backgroundColor: '#1F6F3F', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>Try again</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  // Icon fonts load on first use. Preload them here and ignore failures, so a slow icon font
  // cannot surface as an uncaught error and break the page.
  useEffect(() => {
    for (const icons of [Ionicons, MaterialCommunityIcons]) {
      if (typeof icons.loadFont === 'function') {
        icons.loadFont().catch(() => undefined);
      }
    }
  }, []);

  const [fontsLoaded, fontError] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
  });

  // Never block the app for long: after 3 seconds, show it with the system font instead.
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  const ready = fontsLoaded || fontError || timedOut;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  // Camera and location prompts appear once the app is up.
  useEffect(() => {
    if (ready) void requestAppPermissions();
  }, [ready]);

  // Keep the splash up until the brand font is ready, so no text flashes in a fallback face.
  if (!ready) return <AppLoading />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ReturnPathSync />
      <AppProviders>
        <ThemeBridge>
          <AuthGuard>
            <OfflineBanner />
            <OfflineAwareStack />
          </AuthGuard>
        </ThemeBridge>
      </AppProviders>
    </GestureHandlerRootView>
  );
}

// The root stack takes its background from the theme, so every screen without its own background follows the toggle.
// While offline the banner above already takes the status-bar height, so the screens below start at the top of their own area,
// the way the home page does (its top padding is 0 offline). Every screen reads the top inset from the same context, so all of them follow.
function OfflineAwareStack() {
  const offline = useIsOffline();
  const insets = useSafeAreaInsets();
  if (!offline) return <ThemedStack />;
  return (
    <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
      <ThemedStack />
    </SafeAreaInsetsContext.Provider>
  );
}

function ThemedStack() {
  const p = usePalette();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg } }} />;
}
