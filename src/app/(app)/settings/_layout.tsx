import { Stack } from 'expo-router';

// Settings and the screens opened from it (for example /settings/subscription). Each one is a page in this stack, so the back button goes to the previous one.
export default function SettingsStackLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
