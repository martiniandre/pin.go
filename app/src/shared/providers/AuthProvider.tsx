import { useQueryClient } from '@tanstack/react-query';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';

import {
  ApiError,
  HttpAccountApiClient,
  isNetworkError,
  type AccountApiClient,
} from '@/shared/api/client';
import type {
  AccountDeletionResponse,
  AccountExportResponse,
  AccountProfileResponse,
  AccountProfileUpdateRequest,
  AuthMethodsResponse,
  AuthSessionResponse,
  ConsentListResponse,
  EmailOtpPurpose,
  EmailOtpRequestResponse,
  PasswordResetConfirmResponse,
  PasswordResetRequestResponse,
} from '@/shared/api/types';
import { cancelAllLocalReminders } from '@/features/reminders/lib/localReminders';
import { clearPendingLogs } from '@/features/water-log/lib/offlineQueue';
import { defaultWidgetBridge } from '@/features/widget/providers/nativeWidgetBridge';
import i18n, { normalizeLanguage } from '@/shared/i18n';
import { createNativeOAuthProvider } from '@/shared/lib/oauth';
import {
  clearSessionCache,
  getCachedUser,
  setCachedUser,
} from '@/shared/lib/sessionCache';
import {
  createSecureSessionTokenStore,
  hasStoredWebTokensSync,
  secureTokenStorage,
  type SecureTokenStorage,
} from '@/shared/lib/secureStorage';

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated';

export interface OAuthProviderPort {
  getAppleIdToken(): Promise<string>;
  getGoogleIdToken(): Promise<string>;
  signOutGoogle?: () => Promise<void>;
}

export interface InitialAuthSnapshot {
  status: AuthStatus;
  user: AccountProfileResponse | null;
  reactivationCanceled?: boolean;
}

export interface AuthContextValue {
  apiClient: AccountApiClient;
  status: AuthStatus;
  user: AccountProfileResponse | null;
  reactivationCanceled: boolean;
  hydrationError: unknown | null;
  dismissReactivationNotice: () => void;
  retryHydration: () => Promise<void>;
  signInWithApple: () => Promise<AuthSessionResponse>;
  signInWithGoogle: () => Promise<AuthSessionResponse>;
  signInWithEmail: (input: { email: string; password: string }) => Promise<AuthSessionResponse>;
  signUpWithEmail: (input: {
    email: string;
    password: string;
    displayName?: string;
    termsAccepted?: boolean;
  }) => Promise<AuthSessionResponse>;
  requestEmailOtp: (input: {
    email: string;
    purpose: EmailOtpPurpose;
  }) => Promise<EmailOtpRequestResponse>;
  verifyEmailOtp: (input: {
    email: string;
    code: string;
    purpose: EmailOtpPurpose;
    displayName?: string;
    termsAccepted?: boolean;
  }) => Promise<AuthSessionResponse>;
  submitRequiredConsents: () => Promise<ConsentListResponse>;
  refreshProfile: () => Promise<AccountProfileResponse>;
  updateAccountProfile: (input: AccountProfileUpdateRequest) => Promise<AccountProfileResponse>;
  exportAccountData: () => Promise<AccountExportResponse>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<AccountDeletionResponse>;
  getLinkedAuthMethods: () => Promise<AuthMethodsResponse>;
  linkEmailPassword: (input: { email: string; password: string }) => Promise<AuthMethodsResponse>;
  linkGoogleAccount: () => Promise<AuthMethodsResponse>;
  linkAppleAccount: () => Promise<AuthMethodsResponse>;
  requestPasswordReset: (email: string) => Promise<PasswordResetRequestResponse>;
  confirmPasswordReset: (input: {
    token: string;
    newPassword: string;
  }) => Promise<PasswordResetConfirmResponse>;
}

export interface AuthProviderProps {
  children: React.ReactNode;
  apiClient?: AccountApiClient;
  tokenStorage?: SecureTokenStorage;
  oauthProvider?: OAuthProviderPort;
  initialSnapshot?: InitialAuthSnapshot;
}

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const CONSENT_VERSION = '1.0';

export function resolveDeviceTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof resolved === 'string' && resolved.trim().length > 0) {
      return resolved;
    }
  } catch {
    // Fallback to Brazil default per RNF-20.
  }
  return DEFAULT_TIMEZONE;
}

export const defaultOAuthProvider: OAuthProviderPort = createNativeOAuthProvider();

function isTerminalAuthError(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false;
  }
  return (
    error.code === 'UNAUTHORIZED' ||
    error.code === 'INVALID_REFRESH_TOKEN' ||
    error.code === 'ACCOUNT_DELETED' ||
    error.status === 401 ||
    error.status === 403
  );
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Manages authenticated session state, SecureStore token persistence, startup hydration, and LGPD consent status.
 */
function resolveInitialAuthStatus(
  initialSnapshot: InitialAuthSnapshot | undefined,
  tokenStorage: SecureTokenStorage,
): AuthStatus {
  if (initialSnapshot) {
    return initialSnapshot.status;
  }
  if (Platform.OS === 'web' && tokenStorage === secureTokenStorage) {
    if (typeof window === 'undefined' || !hasStoredWebTokensSync()) {
      return 'unauthenticated';
    }
  }
  return 'loading';
}

export function AuthProvider({
  children,
  apiClient: injectedClient,
  tokenStorage = secureTokenStorage,
  oauthProvider = defaultOAuthProvider,
  initialSnapshot,
}: AuthProviderProps) {
  const queryClient = useQueryClient();

  const initialStatus = resolveInitialAuthStatus(initialSnapshot, tokenStorage);
  const [status, setStatus] = useState<AuthStatus>(initialStatus);
  const [user, setUser] = useState<AccountProfileResponse | null>(initialSnapshot?.user ?? null);
  const [reactivationCanceled, setReactivationCanceled] = useState<boolean>(
    initialSnapshot?.reactivationCanceled ?? false,
  );
  const [hydrationError, setHydrationError] = useState<unknown | null>(null);

  const tokenStore = useMemo(
    () => createSecureSessionTokenStore(tokenStorage),
    [tokenStorage],
  );

  const handleSessionExpired = useCallback(() => {
    void oauthProvider.signOutGoogle?.().catch(() => undefined);
    void defaultWidgetBridge.clearSnapshot().catch(() => undefined);
    void cancelAllLocalReminders().catch(() => undefined);
    clearPendingLogs();
    clearSessionCache();
    queryClient.clear();
    setUser(null);
    setReactivationCanceled(false);
    setHydrationError(null);
    setStatus('unauthenticated');
  }, [oauthProvider, queryClient]);

  const apiClient = useMemo(
    () =>
      injectedClient ??
      new HttpAccountApiClient({
        tokenStore,
        onSessionExpired: handleSessionExpired,
      }),
    [injectedClient, tokenStore, handleSessionExpired],
  );

  const fetchHydrationOutcome = useCallback(
    async (options?: {
      onOptimisticUser?: (cachedUser: AccountProfileResponse) => void;
    }): Promise<{
      status: AuthStatus;
      user: AccountProfileResponse | null;
      hydrationError: unknown | null;
      resetReactivation: boolean;
    }> => {
      let hydratedFromCache = false;
      let cachedUser: AccountProfileResponse | null = null;
      try {
        const { accessToken, refreshToken } = await tokenStore.getTokens();
        if (!accessToken && !refreshToken) {
          clearSessionCache();
          return {
            status: 'unauthenticated',
            user: null,
            hydrationError: null,
            resetReactivation: false,
          };
        }

        cachedUser = getCachedUser();
        if (cachedUser && options?.onOptimisticUser) {
          hydratedFromCache = true;
          options.onOptimisticUser(cachedUser);
        }

        let profile = await apiClient.getMe();
        if (!profile.has_required_consents) {
          const consentResp = await apiClient.submitConsents({
            consents: [{ document: 'terms_privacy', version: CONSENT_VERSION }],
          });
          profile = {
            ...profile,
            has_required_consents: consentResp.has_required_consents,
            consents: consentResp.consents,
          };
        }
        setCachedUser(profile);
        return {
          status: 'authenticated',
          user: profile,
          hydrationError: null,
          resetReactivation: false,
        };
      } catch (error) {
        if (isTerminalAuthError(error)) {
          await tokenStore.clearTokens();
          clearSessionCache();
          clearPendingLogs();
          void defaultWidgetBridge.clearSnapshot().catch(() => undefined);
          void cancelAllLocalReminders().catch(() => undefined);
          queryClient.clear();
          return {
            status: 'unauthenticated',
            user: null,
            hydrationError: null,
            resetReactivation: true,
          };
        }

        if (hydratedFromCache && cachedUser) {
          return {
            status: 'authenticated',
            user: cachedUser,
            hydrationError: null,
            resetReactivation: false,
          };
        }

        return {
          status: 'loading',
          user: null,
          hydrationError:
            isNetworkError(error) || error instanceof ApiError
              ? error
              : new ApiError(0, 'UNKNOWN_ERROR', 'Unable to hydrate session.'),
          resetReactivation: false,
        };
      }
    },
    [apiClient, queryClient, tokenStore],
  );

  useEffect(() => {
    if (initialSnapshot || initialStatus === 'unauthenticated') {
      return;
    }
    if (Platform.OS === 'web' && typeof window === 'undefined') {
      return;
    }
    let cancelled = false;
    void fetchHydrationOutcome({
      onOptimisticUser: (cachedUser) => {
        if (cancelled) {
          return;
        }
        setUser(cachedUser);
        setHydrationError(null);
        setStatus('authenticated');
      },
    }).then((outcome) => {
      if (cancelled) {
        return;
      }
      setUser(outcome.user);
      setHydrationError(outcome.hydrationError);
      if (outcome.resetReactivation) {
        setReactivationCanceled(false);
      }
      setStatus(outcome.status);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchHydrationOutcome, initialSnapshot, initialStatus]);

  const retryHydration = useCallback(async () => {
    setStatus('loading');
    setHydrationError(null);
    const outcome = await fetchHydrationOutcome();
    setUser(outcome.user);
    setHydrationError(outcome.hydrationError);
    if (outcome.resetReactivation) {
      setReactivationCanceled(false);
    }
    setStatus(outcome.status);
  }, [fetchHydrationOutcome]);

  const applySession = useCallback(
    async (session: AuthSessionResponse): Promise<AuthSessionResponse> => {
      await tokenStore.setTokens({
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
      });

      setCachedUser(session.user);
      setUser(session.user);
      setReactivationCanceled(Boolean(session.reactivation_canceled));
      setHydrationError(null);
      setStatus('authenticated');

      return session;
    },
    [tokenStore],
  );

  const signInWithApple = useCallback(async () => {
    const idToken = await oauthProvider.getAppleIdToken();
    const session = await apiClient.loginWithApple({
      id_token: idToken,
      timezone: resolveDeviceTimezone(),
      terms_accepted: true,
    });
    return applySession(session);
  }, [apiClient, applySession, oauthProvider]);

  const signInWithGoogle = useCallback(async () => {
    const idToken = await oauthProvider.getGoogleIdToken();
    const session = await apiClient.loginWithGoogle({
      id_token: idToken,
      timezone: resolveDeviceTimezone(),
      terms_accepted: true,
    });
    return applySession(session);
  }, [apiClient, applySession, oauthProvider]);

  const signInWithEmail = useCallback(
    async ({ email, password }: { email: string; password: string }) => {
      const session = await apiClient.loginWithEmail({
        email: email.trim(),
        password,
      });
      return applySession(session);
    },
    [apiClient, applySession],
  );

  const signUpWithEmail = useCallback(
    async ({
      email,
      password,
      displayName,
      termsAccepted = true,
    }: {
      email: string;
      password: string;
      displayName?: string;
      termsAccepted?: boolean;
    }) => {
      const trimmedName = displayName?.trim();
      const session = await apiClient.signUpWithEmail({
        email: email.trim(),
        password,
        display_name: trimmedName ? trimmedName : undefined,
        timezone: resolveDeviceTimezone(),
        terms_accepted: termsAccepted,
      });
      return applySession(session);
    },
    [apiClient, applySession],
  );

  const requestEmailOtp = useCallback(
    async ({ email, purpose }: { email: string; purpose: EmailOtpPurpose }) => {
      return apiClient.requestEmailOtp({
        email: email.trim(),
        purpose,
        locale: normalizeLanguage(i18n.language),
      });
    },
    [apiClient],
  );

  const verifyEmailOtp = useCallback(
    async ({
      email,
      code,
      purpose,
      displayName,
      termsAccepted = false,
    }: {
      email: string;
      code: string;
      purpose: EmailOtpPurpose;
      displayName?: string;
      termsAccepted?: boolean;
    }) => {
      const trimmedName = displayName?.trim();
      const session = await apiClient.verifyEmailOtp({
        email: email.trim(),
        code: code.trim(),
        purpose,
        display_name: trimmedName ? trimmedName : undefined,
        timezone: resolveDeviceTimezone(),
        terms_accepted: termsAccepted,
      });
      return applySession(session);
    },
    [apiClient, applySession],
  );

  const submitRequiredConsents = useCallback(async () => {
    const response = await apiClient.submitConsents({
      consents: [{ document: 'terms_privacy', version: CONSENT_VERSION }],
    });

    setUser((prev) =>
      prev
        ? {
            ...prev,
            has_required_consents: response.has_required_consents,
            consents: response.consents,
          }
        : prev,
    );
    setStatus('authenticated');

    return response;
  }, [apiClient]);

  const refreshProfile = useCallback(async () => {
    const profile = await apiClient.getMe();
    setCachedUser(profile);
    setUser(profile);
    setStatus('authenticated');
    return profile;
  }, [apiClient]);

  const updateAccountProfile = useCallback(
    async (input: AccountProfileUpdateRequest) => {
      const updatedUser = await apiClient.updateAccountProfile(input);
      setCachedUser(updatedUser);
      setUser(updatedUser);
      return updatedUser;
    },
    [apiClient],
  );

  const exportAccountData = useCallback(() => {
    return apiClient.exportAccount();
  }, [apiClient]);

  const signOut = useCallback(async () => {
    try {
      const { refreshToken } = await tokenStore.getTokens();
      if (refreshToken) {
        await apiClient.logout({ refresh_token: refreshToken });
      }
    } catch {
      // Local sign-out always clears SecureStore even if network logout cannot complete.
    } finally {
      await oauthProvider.signOutGoogle?.().catch(() => undefined);
      await defaultWidgetBridge.clearSnapshot().catch(() => undefined);
      await cancelAllLocalReminders().catch(() => undefined);
      clearPendingLogs();
      clearSessionCache();
      await tokenStore.clearTokens();
      queryClient.clear();
      setUser(null);
      setReactivationCanceled(false);
      setHydrationError(null);
      setStatus('unauthenticated');
    }
  }, [apiClient, oauthProvider, queryClient, tokenStore]);

  const deleteAccount = useCallback(async () => {
    const result = await apiClient.deleteAccount();
    await oauthProvider.signOutGoogle?.().catch(() => undefined);
    await defaultWidgetBridge.clearSnapshot().catch(() => undefined);
    await cancelAllLocalReminders().catch(() => undefined);
    clearPendingLogs();
    clearSessionCache();
    await tokenStore.clearTokens();
    queryClient.clear();
    setUser(null);
    setReactivationCanceled(false);
    setHydrationError(null);
    setStatus('unauthenticated');
    return result;
  }, [apiClient, oauthProvider, queryClient, tokenStore]);

  const dismissReactivationNotice = useCallback(() => {
    setReactivationCanceled(false);
  }, []);

  const getLinkedAuthMethods = useCallback(() => {
    return apiClient.getAuthMethods();
  }, [apiClient]);

  const linkEmailPassword = useCallback(
    async (input: { email: string; password: string }) => {
      const response = await apiClient.linkEmailMethod({
        email: input.email.trim(),
        password: input.password,
      });
      setUser((prev) => (prev ? { ...prev, email: input.email.trim() } : prev));
      return response;
    },
    [apiClient],
  );

  const linkGoogleAccount = useCallback(async () => {
    const idToken = await oauthProvider.getGoogleIdToken();
    return apiClient.linkGoogleMethod({ id_token: idToken });
  }, [apiClient, oauthProvider]);

  const linkAppleAccount = useCallback(async () => {
    const idToken = await oauthProvider.getAppleIdToken();
    return apiClient.linkAppleMethod({ id_token: idToken });
  }, [apiClient, oauthProvider]);

  const requestPasswordReset = useCallback(
    (email: string) => apiClient.requestPasswordReset({ email: email.trim() }),
    [apiClient],
  );

  const confirmPasswordReset = useCallback(
    (input: { token: string; newPassword: string }) =>
      apiClient.confirmPasswordReset({
        token: input.token.trim(),
        new_password: input.newPassword,
      }),
    [apiClient],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      apiClient,
      status,
      user,
      reactivationCanceled,
      hydrationError,
      dismissReactivationNotice,
      retryHydration,
      signInWithApple,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      requestEmailOtp,
      verifyEmailOtp,
      submitRequiredConsents,
      refreshProfile,
      updateAccountProfile,
      exportAccountData,
      signOut,
      deleteAccount,
      getLinkedAuthMethods,
      linkEmailPassword,
      linkGoogleAccount,
      linkAppleAccount,
      requestPasswordReset,
      confirmPasswordReset,
    }),
    [
      apiClient,
      status,
      user,
      reactivationCanceled,
      hydrationError,
      dismissReactivationNotice,
      retryHydration,
      signInWithApple,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      requestEmailOtp,
      verifyEmailOtp,
      submitRequiredConsents,
      refreshProfile,
      updateAccountProfile,
      exportAccountData,
      signOut,
      deleteAccount,
      getLinkedAuthMethods,
      linkEmailPassword,
      linkGoogleAccount,
      linkAppleAccount,
      requestPasswordReset,
      confirmPasswordReset,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Accesses the authenticated session state and account actions from AuthProvider.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
