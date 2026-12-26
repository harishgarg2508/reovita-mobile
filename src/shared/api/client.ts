import { create, type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';

import { API_URL } from '../config/environment';
import { getFirebaseAuth } from '../lib/firebase';
import { isPhoneOffline } from '../lib/network-status';
import { getAccessToken, notifyUnauthorized, setAccessToken } from './auth-client';
import { mapApiError } from './errors';

interface SessionTokens {
  codename: string;
  access_token: string;
}

// The only axios instance in the app. Import `api` from '@shared/api'.
export const api = create({
  baseURL: API_URL,
  timeout: 30_000,
  // The web build also gets the HttpOnly cookie set by login.
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

// Used only for the refresh call itself, so a failed refresh cannot loop back into this interceptor.
const plain = create({ baseURL: API_URL, timeout: 30_000, withCredentials: true });

let refreshing: Promise<SessionTokens | null> | null = null;

// Signs in again without the user, from the Firebase sign-in the device still holds. Firebase keeps its own long-lived sign-in and
// renews its ID token (which lasts one hour) by itself when it is asked for one, so a fresh ID token is always available while the
// user is signed in to Firebase. That ID token goes to the server exactly as at sign-in, and a new VITA session comes back.
// Returns null when there is no Firebase sign-in, or the server does not accept it; it rejects when the network is the problem.
// Firebase sometimes throws the browser's own fetch error instead of its network code. Offline, that is a network failure, not a sign-out.
function isNetworkFailure(error: unknown): boolean {
  if ((error as { code?: string }).code === 'auth/network-request-failed') return true;
  if (error instanceof TypeError) return true;
  return /failed to fetch|network/i.test((error as { message?: string }).message ?? '');
}

async function signInFromFirebase(): Promise<SessionTokens | null> {
  const auth = getFirebaseAuth();
  if (!auth) return null;
  // Firebase restores its saved sign-in from the phone a moment after start-up. Wait for that, so a slow phone is not taken for signed out (which would show login).
  const ready = (auth as { authStateReady?: () => Promise<void> }).authStateReady?.();
  if (ready) await Promise.race([ready, new Promise<void>((resolve) => setTimeout(resolve, 10_000))]);
  const user = auth.currentUser;
  if (!user) return null;
  // Offline, the Firebase user on the device still stands: keep the session and do not ask for a sign-in.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('refresh_unavailable');

  let idToken: string;
  try {
    // getIdToken renews the token when it has expired or is about to.
    idToken = await user.getIdToken();
  } catch (error) {
    if (isNetworkFailure(error)) throw new Error('refresh_unavailable');
    return null;
  }
  try {
    const { data } = await plain.post<{ data: SessionTokens }>('/v1/auth/login', { id_token: idToken });
    setAccessToken(data.data.access_token);
    return data.data;
  } catch (error) {
    const status = (error as AxiosError).response?.status;
    if (status !== undefined && status >= 400 && status < 500) return null;
    throw new Error('refresh_unavailable');
  }
}

// Gives a new access token for the session that is still open. Access tokens do not expire and there is no refresh token: the
// Firebase sign-in on the device is used to sign in again (signInFromFirebase). Concurrent callers share one request.
// Resolves to the new session, or to null when the user really has to sign in again. It REJECTS when the server could not be asked.
// Web only: the HttpOnly cookie set at login still carries the session across a page reload. This asks the server with it, and never signs in
// from Firebase. Null when the cookie is missing or refused. The plain client has no interceptors, so a refusal does not start a sign-in.
export async function sessionFromCookie(): Promise<{ codename: string } | null> {
  try {
    const { data } = await plain.get<{ codename?: string; data?: { codename?: string } }>('/v1/auth/me');
    const codename = data.data?.codename ?? data.codename;
    return codename ? { codename } : null;
  } catch {
    return null;
  }
}

export function refreshSession(): Promise<SessionTokens | null> {
  if (!refreshing) {
    refreshing = signInFromFirebase().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

// Offline, no request leaves the phone: screens keep the data already kept on the phone.
api.interceptors.request.use((config) => {
  if (isPhoneOffline()) return Promise.reject(new Error('You are offline. Showing the data kept on this phone.'));
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

type RetryableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config as RetryableConfig | undefined;
    const isAuthCall = config?.url?.startsWith('/v1/auth/') ?? false;
    if (error?.response?.status === 401 && config && !config._retried && !isAuthCall) {
      config._retried = true;
      let session: SessionTokens | null;
      try {
        session = await refreshSession();
      } catch {
        // The server could not be reached to renew the session. The user stays signed in; this request just fails.
        return Promise.reject(mapApiError(error));
      }
      if (session) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
        return api(config);
      }
      notifyUnauthorized();
    } else if (error?.response?.status === 401) {
      notifyUnauthorized();
    }
    return Promise.reject(mapApiError(error));
  },
);
