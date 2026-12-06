import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';

import { PetNameScreen } from '@/features/onboarding';
import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakePet,
  buildFakeUser,
} from '@/shared/api';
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

describe('PetNameScreen (Tela 3 Dê um nome)', () => {
  afterEach(async () => {
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('keeps Continuar disabled when empty, fills from suggestion chip, updates color, and submits PATCH /v1/pet', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({ needs_setup: true }),
    });
    const onNavigateToGoal = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <PetNameScreen onNavigateToGoal={onNavigateToGoal} />
      </AppProviders>,
    );

    expect(screen.getByText('PASSO 1 DE 3')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Conheça sua gota' })).toBeOnTheScreen();

    const continueButton = screen.getByTestId('pet-name-continue');
    expect(continueButton).toBeDisabled();
    expect(screen.getByTestId('pet-name-counter')).toHaveTextContent('0 de 20 letras');

    // Tap suggestion chip
    await fireEvent.press(screen.getByTestId('pet-name-suggestion-Bolha'));
    expect(screen.getByTestId('pet-name-input')).toHaveProp('value', 'Bolha');
    expect(screen.getByTestId('pet-name-counter')).toHaveTextContent('5 de 20 letras');
    expect(continueButton).toBeEnabled();

    // Enforce 20-char limit
    await fireEvent.changeText(
      screen.getByTestId('pet-name-input'),
      'NomeMuitoCompridoParaGota',
    );
    expect(screen.getByTestId('pet-name-input')).toHaveProp('value', 'NomeMuitoCompridoPar');
    expect(screen.getByTestId('pet-name-counter')).toHaveTextContent('20 de 20 letras');

    await fireEvent.changeText(screen.getByTestId('pet-name-input'), 'Orvalho');

    // Select color with non-color indicator
    const tealSwatch = screen.getByTestId('pet-color-teal');
    await fireEvent.press(tealSwatch);
    expect(tealSwatch).toBeSelected();
    expect(screen.getByTestId('pet-color-teal-selected')).toBeOnTheScreen();

    await fireEvent.press(continueButton);

    await waitFor(() => expect(onNavigateToGoal).toHaveBeenCalledTimes(1));
    expect(apiClient.calls).toContainEqual({
      method: 'updatePet',
      payload: { name: 'Orvalho', color: 'teal' },
    });
  });

  it('shows offline error with Tentar de novo and recovers on retry', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({ needs_setup: true }),
    });
    const onNavigateToGoal = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <PetNameScreen onNavigateToGoal={onNavigateToGoal} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('pet-name-suggestion-Pingo'));
    apiClient.simulatedError = new ApiError(0, 'NETWORK_ERROR', 'Offline');

    await fireEvent.press(screen.getByTestId('pet-name-continue'));

    expect(
      await screen.findByText('Sem conexão no momento. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(onNavigateToGoal).toHaveBeenCalledTimes(1));
  });
});
