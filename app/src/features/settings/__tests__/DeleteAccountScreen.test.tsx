import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import { Share } from 'react-native';

import { DeleteAccountScreen } from '@/features/settings';
import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakeUser,
} from '@/shared/api';
import i18n from '@/shared/i18n';
import { SECURE_STORAGE_KEYS, type SecureTokenStorage } from '@/shared/lib/secureStorage';
import { AppProviders } from '@/shared/providers/AppProviders';
import { theme } from '@/shared/theme/tokens';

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

describe('DeleteAccountScreen (Tela 16 Excluir conta)', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('keeps Excluir minha conta disabled until checkbox is checked, then deletes account, clears SecureStore, and shows done state', async () => {
    const user = buildFakeUser({
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const storage = createMemoryStorage({
      [SECURE_STORAGE_KEYS.accessToken]: 'token-1',
      [SECURE_STORAGE_KEYS.refreshToken]: 'refresh-1',
    });
    const apiClient = new FakeAccountApiClient({ initialUser: user });
    const onNavigateToSignIn = jest.fn();
    const onBack = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={storage}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <DeleteAccountScreen
          onBack={onBack}
          onNavigateToSignIn={onNavigateToSignIn}
        />
      </AppProviders>,
    );

    expect(screen.getByRole('header', { name: 'Excluir conta' })).toBeOnTheScreen();
    expect(
      screen.getByText('Você tem 30 dias para desistir entrando de novo'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Uma assinatura ativa é cancelada')).toBeOnTheScreen();
    expect(
      screen.getByText('Recibos ficam guardados por obrigação fiscal'),
    ).toBeOnTheScreen();

    const submitButton = screen.getByTestId('delete-account-submit');
    expect(submitButton).toBeDisabled();
    expect(submitButton).toHaveStyle({ backgroundColor: theme.colors.disabled });

    await fireEvent.press(screen.getByTestId('delete-account-checkbox'));

    expect(submitButton).toBeEnabled();
    expect(submitButton).toHaveStyle({ backgroundColor: theme.colors.destructive });

    await fireEvent.press(submitButton);

    expect(await screen.findByTestId('delete-account-done')).toBeOnTheScreen();
    expect(storage.store.get(SECURE_STORAGE_KEYS.accessToken)).toBeUndefined();
    expect(storage.store.get(SECURE_STORAGE_KEYS.refreshToken)).toBeUndefined();

    // Even the header Back button in done state exits to SignIn rather than returning to tabs
    await fireEvent.press(screen.getByTestId('delete-account-done-header-back'));
    expect(onNavigateToSignIn).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('delete-account-back-signin'));
    expect(onNavigateToSignIn).toHaveBeenCalledTimes(2);
  });

  it('redirects Back to SignIn when status is unauthenticated', async () => {
    const onBack = jest.fn();
    const onNavigateToSignIn = jest.fn();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <DeleteAccountScreen
          onBack={onBack}
          onNavigateToSignIn={onNavigateToSignIn}
        />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('delete-account-header-back'));
    expect(onNavigateToSignIn).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('exports data before deleting when pressing Exportar meus dados antes', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    const user = buildFakeUser({
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const apiClient = new FakeAccountApiClient({ initialUser: user });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <DeleteAccountScreen />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('delete-account-export-button'));

    await waitFor(() => expect(shareSpy).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText('Seus dados em JSON foram preparados para exportação.'),
    ).toBeOnTheScreen();
  });

  it('handles offline failure on deletion with Tentar de novo and supports back navigation', async () => {
    const user = buildFakeUser({
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });
    const onBack = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <DeleteAccountScreen onBack={onBack} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('delete-account-header-back'));
    expect(onBack).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('delete-account-checkbox'));
    await fireEvent.press(screen.getByTestId('delete-account-submit'));

    expect(
      await screen.findByText('Sem conexão no momento. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByTestId('delete-account-done')).toBeOnTheScreen();
  });
});
