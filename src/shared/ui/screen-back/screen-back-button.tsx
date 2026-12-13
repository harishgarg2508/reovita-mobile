import type { Href } from 'expo-router';

// The router methods this helper needs. Keeps the helper free of expo-router's generic Router type.
interface BackRouter {
  canGoBack: () => boolean;
  dismissAll: () => void;
  replace: (href: Href) => void;
}

// Back leaves the screen with a clean history: the screens opened on the way here are removed, then the route is replaced with the fallback, so
// pressing the phone's back does not reopen an earlier screen. Clearing is only asked for where there is history to clear; a screen directly in the
// drawer has no stack, and asking that stack to clear is an unhandled action.
export function goBackOr(router: BackRouter, fallback: Href) {
  if (router.canGoBack()) router.dismissAll();
  router.replace(fallback);
}
