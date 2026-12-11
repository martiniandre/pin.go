import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';

import { EmailAuthScreen, SignInScreen } from '@/features/onboarding';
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

describe('SignInScreen & EmailAuthScreen (RF-01)', () => {
  afterEach(async () => {
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('renders welcome hub with Google, Email login, Create account link, and legal modals', async () => {
    const onNavigateToEmailLogin = jest.fn();
    const onNavigateToEmailSignup = jest.fn();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <SignInScreen
          onNavigateToEmailLogin={onNavigateToEmailLogin}
          onNavigateToEmailSignup={onNavigateToEmailSignup}
        />
      </AppProviders>,
    );

    expect(screen.getByText('pin.go')).toBeOnTheScreen();
    expect(screen.getByLabelText('Pingo, uma gota sorridente')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continuar com Apple' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continuar com Google' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Entrar com e-mail' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('signin-email-button'));
    expect(onNavigateToEmailLogin).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('signin-create-account-button'));
    expect(onNavigateToEmailSignup).toHaveBeenCalledTimes(1);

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

  it('shows friendly error with Tentar de novo on Google failure and recovers on retry', async () => {
    const oauthProvider: OAuthProviderPort = {
      getAppleIdToken: jest.fn(async () => 'apple-id-token'),
      getGoogleIdToken: jest.fn(async () => 'google-id-token'),
    };
    const apiClient = new FakeAccountApiClient({
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });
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
    expect(
      await screen.findByText('Sem conexão no momento. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
  });

  it('completes passwordless 6-digit OTP signup with required Terms acceptance', async () => {
    const apiClient = new FakeAccountApiClient();
    const onSuccess = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <EmailAuthScreen mode="signup" onSuccess={onSuccess} />
      </AppProviders>,
    );

    await fireEvent.changeText(screen.getByTestId('email-auth-email-input'), 'invalid');
    await fireEvent.press(screen.getByTestId('email-auth-send-code'));
    expect(screen.getByText('Digite um e-mail válido.')).toBeOnTheScreen();
    expect(screen.getByTestId('email-auth-terms-error')).toBeOnTheScreen();
    expect(apiClient.calls).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('email-auth-name-input'), 'Ana');
    await fireEvent.changeText(screen.getByTestId('email-auth-email-input'), 'ana@example.com');
    await fireEvent.press(screen.getByTestId('email-auth-terms-checkbox'));
    await fireEvent.press(screen.getByTestId('email-auth-send-code'));

    expect(await screen.findByTestId('email-auth-otp-input')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId('email-auth-otp-input'), '482910');
    await fireEvent.press(screen.getByTestId('email-auth-verify-code'));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(apiClient.calls).toContainEqual({
      method: 'verifyEmailOtp',
      payload: expect.objectContaining({
        email: 'ana@example.com',
        code: '482910',
        purpose: 'signup',
        display_name: 'Ana',
        terms_accepted: true,
      }),
    });
  });

  it('shows friendly error on invalid OTP code during email login and succeeds with valid code', async () => {
    const apiClient = new FakeAccountApiClient();
    const onSuccess = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <EmailAuthScreen mode="login" onSuccess={onSuccess} />
      </AppProviders>,
    );

    await fireEvent.changeText(screen.getByTestId('email-auth-email-input'), 'ana@example.com');
    await fireEvent.press(screen.getByTestId('email-auth-send-code'));

    expect(await screen.findByTestId('email-auth-otp-input')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId('email-auth-otp-input'), '000000');
    await fireEvent.press(screen.getByTestId('email-auth-verify-code'));
    expect(
      await screen.findByText(
        'Código inválido ou expirado. Tente novamente ou peça um novo código.',
      ),
    ).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId('email-auth-otp-input'), '654321');
    await fireEvent.press(screen.getByTestId('email-auth-verify-code'));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  });
});
