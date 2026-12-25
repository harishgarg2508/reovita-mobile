import { Redirect, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { useActiveConsent } from '@entities/consent';
import { useProfileCompleteness } from '@entities/profile';
import { ConsentScreen } from '@features/consent-grant';
import type { ConsentScreenId } from '@entities/consent';

// The URL names the consent screen to open:
//   /consent                                -> welcome
//   /consent?health_consent_screen=true     -> "Store my health data"
//   /consent?ai_consent_screen=true         -> "Process my reports with AI"
//   /consent?final_consent_confirm_screen=true -> "You stay in control"
//   /consent?review=true                    -> opens the screens again to read them, even when consent is given
// While the user moves through the carousel, the URL is kept in step with the current screen.
// When health consent is already given, the first-run screens are skipped and the dashboard opens.
export default function ConsentRoute() {
  const { health_consent_screen, ai_consent_screen, final_consent_confirm_screen, review } = useLocalSearchParams<{
    health_consent_screen?: string;
    ai_consent_screen?: string;
    final_consent_confirm_screen?: string;
    review?: string;
  }>();
  const consent = useActiveConsent('health_data');
  const status = useProfileCompleteness();

  // Onboarding complete: always the dashboard. Only the review link opens the screens again.
  if (review !== 'true') {
    if (consent.isLoading || status.isLoading) return <View style={{ flex: 1, backgroundColor: '#F6F1E7' }} />;
    if (status.data?.dashboard_access) return <Redirect href="/(app)/(tabs)/dashboard" />;
    if (consent.isSuccess && consent.granted) return <Redirect href="/(app)/(tabs)/dashboard" />;
  }

  let startScreen: ConsentScreenId = 'welcome';
  if (health_consent_screen === 'true') startScreen = 'storage';
  else if (ai_consent_screen === 'true') startScreen = 'ai';
  else if (final_consent_confirm_screen === 'true') startScreen = 'controls';
  return <ConsentScreen startScreen={startScreen} />;
}
