import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { FaintedScreen } from '@/features/pet';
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

describe('FaintedScreen (Tela 13)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('pt-BR');
  });

  afterEach(async () => {
    await cleanup();
  });

  it('renders 0 lives, saved points/history summary, and wakes pet with 1 cup', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        name: 'Pingo',
        state: 'fainted',
        lives: 0,
        max_lives: 4,
        points: 420,
        streak: 0,
        pending_events: ['life_lost'],
      }),
    });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <FaintedScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('fainted-title')).toHaveTextContent('O Pingo desmaiou');
    expect(screen.getByTestId('fainted-hearts')).toHaveProp(
      'accessibilityLabel',
      '0 de 4 vidas',
    );
    expect(screen.getByText('420 pontos guardados')).toBeOnTheScreen();
    expect(screen.getByText('Visuais e histórico guardados')).toBeOnTheScreen();
    expect(screen.getByText('Sequência recomeça do 1')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('fainted-wake-button'));

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
    expect(apiClient.calls).toContainEqual({
      method: 'createWaterLog',
      payload: expect.objectContaining({
        volume_ml: 250,
        container: 'cup',
        drink: 'water',
      }),
    });
    expect(apiClient.calls).toContainEqual({
      method: 'ackPetEvents',
      payload: { events: ['life_lost'] },
    });
    expect(apiClient.pet.state).toBe('happy');
    expect(apiClient.pet.lives).toBe(1);
    expect(apiClient.pet.streak).toBe(1);
  });

  it('shows error banner with Tentar de novo when wake request fails offline', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        state: 'fainted',
        lives: 0,
      }),
    });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <FaintedScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('fainted-wake-button')).toBeOnTheScreen();

    apiClient.simulatedError = new ApiError(0, 'NETWORK_ERROR', 'Offline');
    await fireEvent.press(screen.getByTestId('fainted-wake-button'));

    const retryButton = await screen.findByRole('button', { name: 'Tentar de novo' });
    expect(screen.getByTestId('fainted-error-banner')).toBeOnTheScreen();
    expect(onNavigateToHome).not.toHaveBeenCalled();

    apiClient.simulatedError = null;
    await fireEvent.press(retryButton);
    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
  });
});
