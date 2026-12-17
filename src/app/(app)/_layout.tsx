import { Redirect } from 'expo-router';
import { Drawer } from 'expo-router/drawer';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AppDrawerContent } from '@app-root/navigation/app-drawer-content';
import { useAppDispatch, useAppSelector } from '@app-root/store';
import { useActiveConsent } from '@entities/consent';
import { useProfileCompleteness } from '@entities/profile';
import { selectIsSignedIn, sessionCleared } from '@entities/session';
import { isApiError } from '@shared/api';
import { ServerUnreachableScreen } from '@widgets/server-unreachable';
import { KeyboardAvoid } from '@shared/ui/keyboard-avoid';
import { usePalette } from '@shared/ui/theme';
import { AccessRequestPrompt } from '@features/access-approve';
import { StepTracker } from '@features/social';
import { TABS_GENERATION_KEY, useIsFamilyView } from '@features/profile-switch';

const ACCENT = '#1F6F3F';

// Screens that exist only as pushed detail pages. They stay out of the side menu.
const HIDDEN_FROM_MENU = {
  drawerItemStyle: { display: 'none' as const },
};

// Gatekeeper for every screen under (app): sign-in, then health consent, then onboarding step 1.
// Signed-in screens sit behind a side drawer.
export default function AppLayout() {
  const familyView = useIsFamilyView();
  // Changes on every profile switch, so the tabs start again on the dashboard (see startFreshTabs).
  const tabsGeneration = useQuery({ queryKey: TABS_GENERATION_KEY, queryFn: () => 0, staleTime: Infinity }).data ?? 0;
  const p = usePalette();
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector(selectIsSignedIn);
  const consent = useActiveConsent('health_data');
  const status = useProfileCompleteness();
  const unauthorized =
    isApiError(consent.error, 'unauthorized') || isApiError(status.error, 'unauthorized');

  useEffect(() => {
    if (unauthorized && signedIn) {
      dispatch(sessionCleared());
    }
  }, [dispatch, signedIn, unauthorized]);

  if (unauthorized && !signedIn) {
    return <Redirect href="/(auth)/login" />;
  }
  if (unauthorized) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (consent.isLoading || status.isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  // A failed request is not a missing consent: show the "can't reach" screen and retry, do not send the person to consent.
  if (consent.isError || status.isError) {
    return (
      <ServerUnreachableScreen
        retrying={consent.isFetching || status.isFetching}
        onRetry={() => Promise.all([consent.refetch(), status.refetch()])}
      />
    );
  }
  // Onboarding complete: the dashboard opens. The server still rejects writes without consent.
  // Without this, a revoked consent would loop between this guard and the consent route.
  if (!consent.granted && !status.data?.dashboard_access) {
    return <Redirect href="/(auth)/consent" />;
  }
  if (!status.data?.dashboard_access) {
    return <Redirect href="/onboarding/step-1" />;
  }

  return (
    <KeyboardAvoid>
    <Drawer
      // Back goes to the screen the person came from. The default goes to the first screen, which then shows the tab used last (for example Records).
      backBehavior="history"
      drawerContent={(props) => <AppDrawerContent {...props} />}
      screenOptions={{
        headerShown: true,
        headerTitle: '',
        headerShadowVisible: false,
        headerStyle: { backgroundColor: p.bg },
        headerTintColor: p.text,
        drawerStyle: { backgroundColor: p.bg },
        sceneStyle: { backgroundColor: p.bg },
        drawerActiveTintColor: ACCENT,
        drawerLabelStyle: { fontWeight: '600' },
      }}>
      {/* Bottom-dock tabs draw their own chrome. */}
      <Drawer.Screen name="(tabs)" getId={() => `tabs-${tabsGeneration}`} options={{ headerShown: false, drawerLabel: 'Home' }} />
      {/* The score history draws its own header with a back button. */}
      <Drawer.Screen name="health-score" options={{ drawerLabel: 'Health score', headerShown: false }} />
      {/* The briefing draws its own header with a back button, so the drawer header is hidden here. */}
      <Drawer.Screen name="briefings" options={{ drawerLabel: 'Daily briefings', headerShown: false }} />
      {/* Fit me draws its own header with a back button. It is general exercise guidance, so it is open to everyone. */}
      <Drawer.Screen name="fit-me/index" options={{ drawerLabel: "Fit me", headerShown: false }} />
      {/* The week opens from Fit me, so it is a route of its own but not a menu item. */}
      {/* Move draws its own header with a back button, and opens from a dashboard tile. */}
      <Drawer.Screen name="move" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="meal-scan" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      {/* The calendar draws its own header with a back button, and opens from the home header. */}
      <Drawer.Screen name="calendar" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="metrics" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="fit-me/week" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="fit-me/voice-settings" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="fit-me/history" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="fit-me/notifications" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="fit-me/workout" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="medication-interactions" options={{ drawerLabel: 'Medication check', headerShown: false }} />
      <Drawer.Screen name="codename-qr" options={{ drawerLabel: 'My codename & QR' }} />
      <Drawer.Screen name="notifications/index" options={{ drawerLabel: 'Notifications', headerShown: false }} />
      {/* The social draws its own headers per screen (see social/_layout). */}
      {/* A family view has the health details only, so Social is not in the menu. */}
      {familyView ? null : <Drawer.Screen name="social" options={{ drawerLabel: 'Social', headerShown: false }} />}

      {/* Reports draw their own headers per screen (see reports/_layout). */}
      <Drawer.Screen name="reports" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="settings" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="measurements" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="scan" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="medical-history" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      {/* View-only screens for a family member's health (lifestyle, conditions, reports). */}
      <Drawer.Screen name="health-view/[part]" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="medical-history-entry" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="ask-ai" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="ai-models" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      {/* Food: each screen draws its own header with a back button, and none is a menu item (the dashboard has the cards). */}
      <Drawer.Screen name="subscription" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="subscription/[plan]" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="subscription/usage" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="calorie-tracker" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="calorie-tracker/meal-history" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="fridge-scan" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="meal-history" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="fridge-history" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="food-scan/[id]" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="dietary-history" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="dietary-chart/[id]" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="dietary-guidance" options={{ headerShown: false, ...HIDDEN_FROM_MENU }} />
      <Drawer.Screen name="biomarkers/[code]" options={HIDDEN_FROM_MENU} />
      <Drawer.Screen name="notifications/[id]" options={HIDDEN_FROM_MENU} />
      <Drawer.Screen name="critical-escalation/[report-id]" options={HIDDEN_FROM_MENU} />
    </Drawer>
    <AccessRequestPrompt />
    <StepTracker />
    </KeyboardAvoid>
  );
}
