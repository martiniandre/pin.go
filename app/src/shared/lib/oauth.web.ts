import { OAuthClientError } from '@/shared/api/client';
import type { OAuthProviderPort } from '@/shared/providers/AuthProvider';

export interface NativeOAuthLoader {
  googleWebClientId?: string;
}

/**
 * Web OAuth fallback keeping native Google/Apple SDKs out of the web bundle.
 */
export function createNativeOAuthProvider(): OAuthProviderPort {
  return {
    async getGoogleIdToken(): Promise<string> {
      throw new OAuthClientError(
        'OAUTH_UNAVAILABLE',
        'Native Google Sign-In is not configured in this build.',
      );
    },
    async getAppleIdToken(): Promise<string> {
      throw new OAuthClientError(
        'OAUTH_UNAVAILABLE',
        'Native Apple Sign-In is only available on iOS builds.',
      );
    },
    async signOutGoogle(): Promise<void> {
      // No native Google session on Web.
    },
  };
}
