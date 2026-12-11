import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

import { useAppDispatch, persistor } from '@app-root/store';
import { consentFlowReset } from '@entities/consent';
import { onboardingDraftsReset } from '@entities/onboarding';
import { sessionCleared } from '@entities/session';
import { api, signOutLocally } from '@shared/api';
import { getFirebaseAuth } from '@shared/lib/firebase';
import { clearOfflineCache } from '@shared/lib/offline-cache';

import { unregisterPushDevice } from './register-notifications';

// Signs the user out everywhere on this device:
// server session cookie, stored refresh token, in-memory access token,
// Redux state, persisted Redux data in device storage, and the query cache.
export function useSignOut() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const router = useRouter();

  return useCallback(async () => {
    // The server clears the HttpOnly access-token cookie. A failure here must not block sign-out.
    // The phone stops receiving pushes for this account. Done first, while the access token still works.
    await unregisterPushDevice();
    try {
      await api.post('/v1/auth/logout');
    } catch {
      // Ignored: the local state is cleared below either way.
    }

    signOutLocally();
    // The Firebase sign-in is ended too. The app signs in again from it without asking when a session runs out, so a user who has
    // chosen to log out must not be left signed in to Firebase.
    await getFirebaseAuth()?.signOut().catch(() => undefined);
    // Clears the Google account choice so the next sign-in shows the picker again. Best effort.
    try {
      await GoogleSignin.signOut();
    } catch {
      // Ignored: the VITA session is already cleared.
    }

    dispatch(sessionCleared());
    dispatch(consentFlowReset());
    dispatch(onboardingDraftsReset());

    // Remove the persisted slices (consent, onboarding) from device storage.
    await persistor.purge();
    await clearOfflineCache();
    queryClient.clear();

    router.replace('/(auth)/login');
  }, [dispatch, queryClient, router]);
}
