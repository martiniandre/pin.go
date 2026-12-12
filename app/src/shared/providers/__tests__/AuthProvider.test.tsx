import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { I18nextProvider } from 'react-i18next';

import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakeUser,
} from '@/shared/api';
import i18n from '@/shared/i18n';
import { offlineStorage } from '@/shared/lib/offlineStorage';
import { SECURE_STORAGE_KEYS, type SecureTokenStorage } from '@/shared/lib/secureStorage';
import { getCachedUser, setCachedUser } from '@/shared/lib/sessionCache';
import {
  AuthProvider,
  useAuth,
  type OAuthProviderPort,
} from '@/shared/providers/AuthProvider';

function createMemorySecureStorage(
  initial: Record<string, string> = {},
): SecureTokenStorage & { store: Map<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
}

function createWrapper(options: {
  apiClient: FakeAccountApiClient;
  tokenStorage: SecureTokenStorage;
  oauthProvider?: OAuthProviderPort;
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider
            apiClient={options.apiClient}
            tokenStorage={options.tokenStorage}
            oauthProvider={options.oauthProvider}
          >
            {children}
          </AuthProvider>
        </QueryClientProvider>
      </I18nextProvider>
    );
  };
}

describe('AuthProvider', () => {
  afterEach(async () => {
    await cleanup();
    offlineStorage.clearAll();
  });

  it('hydrates as unauthenticated when SecureStore has no tokens', async () => {
    const tokenStorage = createMemorySecureStorage();
    const apiClient = new FakeAccountApiClient();

    const { result } = await renderHook(() => useAuth(), {
      wrapper: createWrapper({ apiClient, tokenStorage }),
    });

    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));
    expect(result.current.user).toBeNull();
  });

  it('backfills terms_privacy consent and hydrates as authenticated when a legacy session lacks it', async () => {
    const tokenStorage = createMemorySecureStorage({
      [SECURE_STORAGE_KEYS.accessToken]: 'stored-access',
      [SECURE_STORAGE_KEYS.refreshToken]: 'stored-refresh',
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: buildFakeUser({ has_required_consents: false, consents: [] }),
    });

    const { result } = await renderHook(() => useAuth(), {
      wrapper: createWrapper({ apiClient, tokenStorage }),
    });

    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.user?.has_required_consents).toBe(true);
    expect(apiClient.calls.some((call) => call.method === 'submitConsents')).toBe(true);
  });

  it('stores tokens exclusively in SecureStore on login, handles reactivationCanceled, and clears SecureStore on signOut', async () => {
    const tokenStorage = createMemorySecureStorage();
    const apiClient = new FakeAccountApiClient({
      reactivationCanceledOnLogin: true,
    });
    const signOutGoogle = jest.fn(async () => undefined);
    const oauthProvider: OAuthProviderPort = {
      getAppleIdToken: jest.fn(async () => 'apple-token'),
      getGoogleIdToken: jest.fn(async () => 'google-token'),
      signOutGoogle,
    };

    const { result } = await renderHook(() => useAuth(), {
      wrapper: createWrapper({ apiClient, tokenStorage, oauthProvider }),
    });

    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));

    await act(async () => {
      await result.current.signInWithApple();
    });

    expect(result.current.status).toBe('authenticated');
    expect(result.current.reactivationCanceled).toBe(true);
    expect(tokenStorage.store.get(SECURE_STORAGE_KEYS.accessToken)).toBe('fake_access_token_1');
    expect(tokenStorage.store.get(SECURE_STORAGE_KEYS.refreshToken)).toBe('fake_refresh_token_1');
    expect(offlineStorage.getString(SECURE_STORAGE_KEYS.accessToken)).toBeUndefined();
    expect(offlineStorage.getString(SECURE_STORAGE_KEYS.refreshToken)).toBeUndefined();

    await act(async () => {
      result.current.dismissReactivationNotice();
    });
    expect(result.current.reactivationCanceled).toBe(false);

    await act(async () => {
      await result.current.signOut();
    });

    expect(result.current.status).toBe('unauthenticated');
    expect(result.current.user).toBeNull();
    expect(signOutGoogle).toHaveBeenCalledTimes(1);
    expect(tokenStorage.store.get(SECURE_STORAGE_KEYS.accessToken)).toBeUndefined();
    expect(tokenStorage.store.get(SECURE_STORAGE_KEYS.refreshToken)).toBeUndefined();
  });

  it('keeps tokens when offline during startup hydration and recovers on retryHydration', async () => {
    const tokenStorage = createMemorySecureStorage({
      [SECURE_STORAGE_KEYS.accessToken]: 'stored-access',
      [SECURE_STORAGE_KEYS.refreshToken]: 'stored-refresh',
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: buildFakeUser({
        consents: buildDefaultConsents(),
        has_required_consents: true,
      }),
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });

    const { result } = await renderHook(() => useAuth(), {
      wrapper: createWrapper({ apiClient, tokenStorage }),
    });

    await waitFor(() => expect(result.current.hydrationError).not.toBeNull());
    expect(result.current.status).toBe('loading');
    expect(tokenStorage.store.get(SECURE_STORAGE_KEYS.accessToken)).toBe('stored-access');

    apiClient.simulatedError = null;

    await act(async () => {
      await result.current.retryHydration();
    });

    expect(result.current.hydrationError).toBeNull();
    expect(result.current.status).toBe('authenticated');
  });

  it('clears SecureStore after deleteAccount succeeds', async () => {
    const tokenStorage = createMemorySecureStorage({
      [SECURE_STORAGE_KEYS.accessToken]: 'stored-access',
      [SECURE_STORAGE_KEYS.refreshToken]: 'stored-refresh',
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: buildFakeUser({
        consents: buildDefaultConsents(),
        has_required_consents: true,
      }),
    });

    const signOutGoogle = jest.fn(async () => undefined);
    const oauthProvider: OAuthProviderPort = {
      getAppleIdToken: jest.fn(async () => 'apple-token'),
      getGoogleIdToken: jest.fn(async () => 'google-token'),
      signOutGoogle,
    };

    const { result } = await renderHook(() => useAuth(), {
      wrapper: createWrapper({ apiClient, tokenStorage, oauthProvider }),
    });

    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    await act(async () => {
      const response = await result.current.deleteAccount();
      expect(response.grace_period_days).toBe(30);
    });

    expect(result.current.status).toBe('unauthenticated');
    expect(signOutGoogle).toHaveBeenCalledTimes(1);
    expect(getCachedUser()).toBeNull();
    expect(tokenStorage.store.get(SECURE_STORAGE_KEYS.accessToken)).toBeUndefined();
    expect(tokenStorage.store.get(SECURE_STORAGE_KEYS.refreshToken)).toBeUndefined();
  });

  it('hydrates immediately from cached user while offline when tokens exist in SecureStore', async () => {
    const cachedUser = buildFakeUser({
      display_name: 'Cached Andre',
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    setCachedUser(cachedUser);

    const tokenStorage = createMemorySecureStorage({
      [SECURE_STORAGE_KEYS.accessToken]: 'stored-access',
      [SECURE_STORAGE_KEYS.refreshToken]: 'stored-refresh',
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: cachedUser,
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });

    const { result } = await renderHook(() => useAuth(), {
      wrapper: createWrapper({ apiClient, tokenStorage }),
    });

    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.user?.display_name).toBe('Cached Andre');
    expect(result.current.hydrationError).toBeNull();
  });
});
