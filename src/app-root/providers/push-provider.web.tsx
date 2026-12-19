// Push notifications are native only. expo-notifications has no web implementation of the tap and badge functions,
// so the web build mounts nothing here. The native build uses push-provider.tsx.
export function PushProvider() {
  return null;
}
