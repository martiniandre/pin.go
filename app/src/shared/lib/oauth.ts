import { Platform } from 'react-native';

import { OAuthClientError } from '@/shared/api/client';
import type { OAuthProviderPort } from '@/shared/providers/AuthProvider';

interface GoogleSigninModuleLike {
  GoogleSignin?: {
    configure: (options: { webClientId?: string; offlineAccess?: boolean }) => void;
    hasPlayServices: (options?: { showPlayServicesUpdateDialog?: boolean }) => Promise<boolean>;
    signOut?: () => Promise<null | void>;
    signIn: () => Promise<{
      type?: string;
      data?: { idToken?: string | null };
      idToken?: string | null;
    }>;
  };
  statusCodes?: {
    SIGN_IN_CANCELLED?: string;
  };
}

interface AppleAuthModuleLike {
  AppleAuthenticationScope?: {
    FULL_NAME: number;
    EMAIL: number;
  };
  isAvailableAsync: () => Promise<boolean>;
  signInAsync: (options: { requestedScopes: number[] }) => Promise<{
    identityToken?: string | null;
  }>;
}

export interface NativeOAuthLoader {
  loadGoogle?: () => GoogleSigninModuleLike | null;
  loadApple?: () => AppleAuthModuleLike | null;
  googleWebClientId?: string;
}

function defaultLoadGoogle(): GoogleSigninModuleLike | null {
  if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-google-signin/google-signin') as GoogleSigninModuleLike;
  } catch {
    return null;
  }
}

function defaultLoadApple(): AppleAuthModuleLike | null {
  if (Platform.OS !== 'ios' || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-apple-authentication') as AppleAuthModuleLike;
  } catch {
    return null;
  }
}

/**
 * Production native OAuth provider port backed by @react-native-google-signin/google-signin
 * and expo-apple-authentication, with safe fallback on Web and Jest (RF-01, RF-05).
 */
export function createNativeOAuthProvider(loader: NativeOAuthLoader = {}): OAuthProviderPort {
  const loadGoogle = loader.loadGoogle ?? defaultLoadGoogle;
  const loadApple = loader.loadApple ?? defaultLoadApple;
  let googleConfigured = false;

  const ensureGoogleConfigured = (mod: GoogleSigninModuleLike, webClientId: string) => {
    if (!googleConfigured && mod.GoogleSignin) {
      mod.GoogleSignin.configure({
        webClientId,
        offlineAccess: false,
      });
      googleConfigured = true;
    }
  };

  return {
    async signOutGoogle(): Promise<void> {
      const mod = loadGoogle();
      if (!mod?.GoogleSignin?.signOut) {
        return;
      }
      const webClientId = loader.googleWebClientId ?? process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      try {
        if (webClientId) {
          ensureGoogleConfigured(mod, webClientId);
        }
        await mod.GoogleSignin.signOut();
      } catch {
        // Ignore when the user signed in via email or Google Play Services has no active session.
      }
    },

    async getGoogleIdToken(): Promise<string> {
      const mod = loadGoogle();
      const webClientId = loader.googleWebClientId ?? process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      if (!mod?.GoogleSignin || !webClientId) {
        throw new OAuthClientError(
          'OAUTH_UNAVAILABLE',
          'Native Google Sign-In is not configured in this build.',
        );
      }

      ensureGoogleConfigured(mod, webClientId);

      try {
        await mod.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        // Clear any cached Google session so Android always opens the account picker.
        await mod.GoogleSignin.signOut?.().catch(() => undefined);
        const result = await mod.GoogleSignin.signIn();
        if (result?.type === 'cancelled') {
          throw new OAuthClientError('OAUTH_CANCELLED', 'Google Sign-In was canceled.');
        }
        const idToken = result?.data?.idToken ?? result?.idToken ?? null;
        if (!idToken) {
          throw new OAuthClientError(
            'OAUTH_UNAVAILABLE',
            'Google Sign-In did not return an ID token.',
          );
        }
        return idToken;
      } catch (error) {
        if (error instanceof OAuthClientError) {
          throw error;
        }
        const code = (error as { code?: string } | null)?.code;
        if (code && code === mod.statusCodes?.SIGN_IN_CANCELLED) {
          throw new OAuthClientError('OAUTH_CANCELLED', 'Google Sign-In was canceled.');
        }
        throw new OAuthClientError(
          'OAUTH_UNAVAILABLE',
          'Unable to complete native Google Sign-In.',
        );
      }
    },

    async getAppleIdToken(): Promise<string> {
      const mod = loadApple();
      if (!mod) {
        throw new OAuthClientError(
          'OAUTH_UNAVAILABLE',
          'Native Apple Sign-In is only available on iOS builds.',
        );
      }

      const available = await mod.isAvailableAsync();
      if (!available) {
        throw new OAuthClientError(
          'OAUTH_UNAVAILABLE',
          'Apple Sign-In is not available on this device.',
        );
      }

      try {
        const scopes = mod.AppleAuthenticationScope
          ? [mod.AppleAuthenticationScope.FULL_NAME, mod.AppleAuthenticationScope.EMAIL]
          : [];
        const credential = await mod.signInAsync({ requestedScopes: scopes });
        if (!credential.identityToken) {
          throw new OAuthClientError(
            'OAUTH_UNAVAILABLE',
            'Apple Sign-In did not return an identity token.',
          );
        }
        return credential.identityToken;
      } catch (error) {
        if (error instanceof OAuthClientError) {
          throw error;
        }
        const code = (error as { code?: string } | null)?.code;
        if (code === 'ERR_REQUEST_CANCELED') {
          throw new OAuthClientError('OAUTH_CANCELLED', 'Apple Sign-In was canceled.');
        }
        throw new OAuthClientError(
          'OAUTH_UNAVAILABLE',
          'Unable to complete native Apple Sign-In.',
        );
      }
    },
  };
}
