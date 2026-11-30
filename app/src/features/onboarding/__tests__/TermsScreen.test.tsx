import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';

import { TermsScreen } from '@/features/onboarding';
import { ApiError, FakeAccountApiClient, buildFakeUser } from '@/shared/api';
import i18n from '@/shared/i18n';
import type { SecureTokenStorage } from '@/shared/lib/secureStorage';
import { AppProviders } from '@/shared/providers/AppProviders';

function createMemoryStorage(): SecureTokenStorage {
  const store = new Map<string, string>();
  return {
    getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
}

describe('TermsScreen (Tela 2 Termos e privacidade)', () => {
  afterEach(async () => {
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('keeps Continuar disabled until both consent checkboxes are checked, then submits POST /v1/consents', async () => {
    const user = buildFakeUser({ has_required_consents: false, consents: [] });
    const apiClient = new FakeAccountApiClient({ initialUser: user });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user }}
      >
        <TermsScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    expect(screen.getByText('PASSO 1 DE 4')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Antes de começar' })).toBeOnTheScreen();
    expect(screen.getByText('O que guardamos')).toBeOnTheScreen();

    const tosLink = screen.getByRole('link', { name: 'Termos de Uso' });
    const privacyLink = screen.getByRole('link', { name: 'Política de Privacidade' });
    expect(tosLink).toHaveStyle({ minHeight: 44 });
    expect(privacyLink).toHaveStyle({ minHeight: 44 });

    // Opening legal links must work independently without toggling the checkbox
    await fireEvent.press(tosLink);
    expect(screen.getByTestId('legal-document-modal')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Termos de Uso' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('legal-document-modal-close'));

    await fireEvent.press(privacyLink);
    expect(screen.getByRole('header', { name: 'Política de Privacidade' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('legal-document-modal-close'));

    expect(screen.getByTestId('terms-checkbox-privacy')).not.toBeChecked();

    const continueButton = screen.getByTestId('terms-continue-button');
    expect(continueButton).toBeDisabled();
    expect(screen.getByText('Marque as duas caixas para continuar')).toBeOnTheScreen();

    // Check only first box -> still disabled
    await fireEvent.press(screen.getByTestId('terms-checkbox-privacy'));
    expect(continueButton).toBeDisabled();
    expect(apiClient.calls).toHaveLength(0);

    // Check second box -> enabled
    await fireEvent.press(screen.getByTestId('terms-checkbox-hydration'));
    expect(continueButton).toBeEnabled();
    expect(screen.queryByText('Marque as duas caixas para continuar')).toBeNull();

    await fireEvent.press(continueButton);

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
    expect(apiClient.calls[0]).toEqual({
      method: 'submitConsents',
      payload: {
        consents: [
          { document: 'terms_privacy', version: '1.0' },
          { document: 'hydration_data', version: '1.0' },
        ],
      },
    });
  });

  it('shows offline error with Tentar de novo and recovers on retry', async () => {
    const user = buildFakeUser({ has_required_consents: false, consents: [] });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user }}
      >
        <TermsScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('terms-checkbox-privacy'));
    await fireEvent.press(screen.getByTestId('terms-checkbox-hydration'));
    await fireEvent.press(screen.getByTestId('terms-continue-button'));

    expect(
      await screen.findByText('Sem conexão no momento. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
  });

  it('renders English copy when language is en', async () => {
    await i18n.changeLanguage('en');
    const user = buildFakeUser({ has_required_consents: false, consents: [] });

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: user })}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user }}
      >
        <TermsScreen />
      </AppProviders>,
    );

    expect(screen.getByText('STEP 1 OF 4')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Before we start' })).toBeOnTheScreen();
    expect(screen.getByText('Check both boxes to continue')).toBeOnTheScreen();
  });
});
