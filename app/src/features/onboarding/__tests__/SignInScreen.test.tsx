import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';

import { SignInScreen } from '@/features/onboarding';
import { ApiError, FakeAccountApiClient } from '@/shared/api';
import i18n from '@/shared/i18n';
import type { SecureTokenStorage } from '@/shared/lib/secureStorage';
import { AppProviders } from '@/shared/providers/AppProviders';
import type { OAuthProviderPort } from '@/shared/providers/AuthProvider';

function createMemoryStorage(): SecureTokenStorage & { store: Map<string, string> } {
  const store = new Map<string, string>();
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

describe('SignInScreen (Tela 1 Entrar)', () => {
  afterEach(async () => {
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('renders brand, mascot accessibility label, providers, and opens legal modals', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <SignInScreen />
      </AppProviders>,
    );

    expect(screen.getByText('pin.go')).toBeOnTheScreen();
    expect(screen.getByLabelText('Pingo, uma gota sorridente')).toBeOnTheScreen();
    expect(
      screen.getByText('Um pet que vive da sua água. Um copo registrado e ele já fica feliz.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continuar com Apple' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continuar com Google' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Entrar com e-mail' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Termos de Uso'));
    expect(screen.getByTestId('legal-document-modal')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('legal-document-modal-close'));
  });

  it('hides Google sign-in when unconfigured and disables buttons while Google sign-in is in progress', async () => {
    const first = await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <SignInScreen googleSignInEnabled={false} />
      </AppProviders>,
    );

    expect(screen.queryByTestId('signin-apple-button')).toBeNull();
    expect(screen.queryByTestId('signin-google-button')).toBeNull();
    expect(screen.getByTestId('signin-email-button')).toBeOnTheScreen();
    await first.unmount();

    let resolveToken!: (value: string) => void;
    const oauthProvider: OAuthProviderPort = {
      getAppleIdToken: jest.fn(async () => 'apple-id-token'),
      getGoogleIdToken: jest.fn(
        () =>
          new Promise<string>((resolve) => {
            resolveToken = resolve;
          }),
      ),
    };
    const apiClient = new FakeAccountApiClient({ isNewUserOnOAuth: true });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        oauthProvider={oauthProvider}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <SignInScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('signin-google-button'));

    expect(screen.getByTestId('signin-google-button')).toBeBusy();
    expect(screen.getByTestId('signin-google-button')).toBeDisabled();
    expect(screen.getByTestId('signin-email-button')).toBeDisabled();

    resolveToken('google-id-token');

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
  });

  it('routes existing user directly to Home on Google sign-in', async () => {
    const oauthProvider: OAuthProviderPort = {
      getAppleIdToken: jest.fn(async () => 'apple-id-token'),
      getGoogleIdToken: jest.fn(async () => 'google-id-token'),
    };
    const apiClient = new FakeAccountApiClient({ isNewUserOnOAuth: false });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        oauthProvider={oauthProvider}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <SignInScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('signin-google-button'));

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
  });

  it('requires accepting Terms of Use during email signup and submits terms_accepted', async () => {
    const apiClient = new FakeAccountApiClient();
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <SignInScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('signin-email-button'));
    expect(screen.getByTestId('signin-email-form')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('signin-mode-signup'));
    expect(screen.getByTestId('signin-terms-checkbox')).toBeOnTheScreen();

    // Validation prevents invalid submission and missing Terms acceptance
    await fireEvent.changeText(screen.getByTestId('signin-email-input'), 'invalid');
    await fireEvent.changeText(screen.getByTestId('signin-password-input'), '123');
    await fireEvent.press(screen.getByTestId('signin-email-submit'));

    expect(screen.getByText('Digite um e-mail válido.')).toBeOnTheScreen();
    expect(screen.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeOnTheScreen();
    expect(screen.getByTestId('signin-terms-error')).toHaveTextContent(
      'Aceite os Termos de Uso e a Política de Privacidade para criar sua conta.',
    );
    expect(apiClient.calls).toHaveLength(0);

    // Legal document links open from inside signup form
    await fireEvent.press(screen.getByTestId('signin-terms-link'));
    expect(screen.getByTestId('legal-document-modal')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('legal-document-modal-close'));

    await fireEvent.changeText(screen.getByTestId('signin-displayname-input'), 'Ana');
    await fireEvent.changeText(screen.getByTestId('signin-email-input'), 'ana@example.com');
    await fireEvent.changeText(screen.getByTestId('signin-password-input'), 'strong-pass-123');
    await fireEvent.press(screen.getByTestId('signin-terms-checkbox'));
    await fireEvent.press(screen.getByTestId('signin-email-submit'));

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
    expect(apiClient.calls[0]).toEqual({
      method: 'signUpWithEmail',
      payload: expect.objectContaining({
        email: 'ana@example.com',
        display_name: 'Ana',
        terms_accepted: true,
      }),
    });
  });

  it('shows friendly error with Tentar de novo and offline notice on failure', async () => {
    const apiClient = new FakeAccountApiClient({
      simulatedError: new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'),
    });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <SignInScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('signin-email-button'));
    await fireEvent.changeText(screen.getByTestId('signin-email-input'), 'ana@example.com');
    await fireEvent.changeText(screen.getByTestId('signin-password-input'), 'strong-pass-123');
    await fireEvent.press(screen.getByTestId('signin-email-submit'));

    expect(
      await screen.findByText('E-mail ou senha incorretos. Confira os dados e tente de novo.'),
    ).toBeOnTheScreen();

    // Retry while offline first
    apiClient.simulatedError = new ApiError(0, 'NETWORK_ERROR', 'Offline');
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(
      await screen.findByText('Sem conexão no momento. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen();

    // Recover online and retry
    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
  });
});
