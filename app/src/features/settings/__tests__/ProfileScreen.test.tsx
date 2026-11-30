import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import { Share } from 'react-native';

import { ProfileScreen } from '@/features/settings';
import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakeUser,
} from '@/shared/api';
import i18n from '@/shared/i18n';
import { SECURE_STORAGE_KEYS, type SecureTokenStorage } from '@/shared/lib/secureStorage';
import { AppProviders } from '@/shared/providers/AppProviders';

function createMemoryStorage(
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

describe('ProfileScreen (Tela 14 Perfil)', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('renders user card, opens Health Notice modal, and navigates to DeleteAccount', async () => {
    const user = buildFakeUser({
      display_name: 'André',
      timezone: 'America/Sao_Paulo',
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const onNavigateToDeleteAccount = jest.fn();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: user })}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <ProfileScreen onNavigateToDeleteAccount={onNavigateToDeleteAccount} />
      </AppProviders>,
    );

    expect(screen.getByRole('header', { name: 'Perfil' })).toBeOnTheScreen();
    expect(screen.getByText('André')).toBeOnTheScreen();
    expect(screen.getByText('Plano grátis')).toBeOnTheScreen();
    expect(screen.getByText('São Paulo')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('profile-row-health'));
    expect(screen.getByTestId('health-notice-modal')).toBeOnTheScreen();
    expect(
      screen.getByText(/não substitui orientação médica ou nutricional/i),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('health-notice-modal-close'));

    await fireEvent.press(screen.getByTestId('profile-row-delete'));
    expect(onNavigateToDeleteAccount).toHaveBeenCalledTimes(1);
  });

  it('exports JSON via GET /v1/me/export and Share.share for free, and handles retry on failure', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    const user = buildFakeUser({
      display_name: 'Ana',
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <ProfileScreen />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('profile-row-export'));
    expect(screen.getByTestId('profile-export-feedback')).toBeOnTheScreen();
    expect(
      await screen.findByText('Sem conexão no momento. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(shareSpy).toHaveBeenCalledTimes(1));
    expect(shareSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('"exported_at"'),
      }),
    );
    expect(screen.getByTestId('profile-export-feedback')).toBeOnTheScreen();
    expect(
      await screen.findByText('Seus dados em JSON foram preparados para exportação.'),
    ).toBeOnTheScreen();

    // Ensure export feedback banner renders immediately below the account card (not at top of ScrollView)
    const renderedTree = JSON.stringify(screen.toJSON());
    expect(renderedTree.indexOf('profile-export-feedback')).toBeGreaterThan(
      renderedTree.indexOf('profile-account-card'),
    );
  });

  it('clears SecureStore on Sair and invokes onSignedOut', async () => {
    const user = buildFakeUser({
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const storage = createMemoryStorage({
      [SECURE_STORAGE_KEYS.accessToken]: 'active-access',
      [SECURE_STORAGE_KEYS.refreshToken]: 'active-refresh',
    });
    const apiClient = new FakeAccountApiClient({ initialUser: user });
    const onSignedOut = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={storage}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <ProfileScreen onSignedOut={onSignedOut} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('profile-row-signout'));

    await waitFor(() => expect(onSignedOut).toHaveBeenCalledTimes(1));
    expect(storage.store.get(SECURE_STORAGE_KEYS.accessToken)).toBeUndefined();
    expect(storage.store.get(SECURE_STORAGE_KEYS.refreshToken)).toBeUndefined();
  });

  it('displays reactivation notice and email verification flow when applicable', async () => {
    const user = buildFakeUser({
      auth_provider: 'email',
      email_verified: false,
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const apiClient = new FakeAccountApiClient({ initialUser: user });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{
          status: 'authenticated',
          user,
          reactivationCanceled: true,
        }}
      >
        <ProfileScreen />
      </AppProviders>,
    );

    expect(screen.getByTestId('profile-reactivation-banner')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-email-unverified-banner')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar código' }));
    await fireEvent.changeText(screen.getByTestId('verify-email-input'), 'verif_token_123');
    await fireEvent.press(screen.getByTestId('verify-email-submit'));

    expect(
      await screen.findByText('Seu e-mail foi confirmado com sucesso.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('profile-email-unverified-banner')).toBeNull();
  });

  it('shows loading skeleton while profile is hydrating', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'loading', user: null }}
      >
        <ProfileScreen />
      </AppProviders>,
    );

    expect(screen.getByTestId('profile-loading-skeleton')).toBeOnTheScreen();
  });
});
