import { Stack } from 'expo-router';

// The Move section: Move and its own screens (Journeys, Pods, Quests). A stack of its own, so Back returns to Move, not Social.
export default function MoveLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
