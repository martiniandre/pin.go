import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { LifeLostScreen } from '@/features/pet';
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

describe('LifeLostScreen (Tela 12)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('pt-BR');
  });

  afterEach(async () => {
    await cleanup();
  });

  it('renders remaining lives, kept points chip, and acks life_lost + logs cup on CTA press', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        name: 'Pingo',
        state: 'tired',
        lives: 2,
        max_lives: 4,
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
        <LifeLostScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('life-lost-title')).toHaveTextContent(
      'O Pingo perdeu uma vida',
    );
    expect(screen.getByTestId('life-lost-hearts')).toHaveProp(
      'accessibilityLabel',
      '2 de 4 vidas',
    );
    expect(screen.getByTestId('life-lost-subtitle')).toHaveTextContent(
      'Ontem ficou sem registro. Ainda restam 2 vidas, e um copo hoje já conta o dia.',
    );
    expect(screen.getByTestId('life-lost-protected-chip')).toBeOnTheScreen();
    expect(screen.getByText('Pontos e visuais continuam guardados')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('life-lost-log-cup-button'));

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
    expect(apiClient.calls).toContainEqual({
      method: 'ackPetEvents',
      payload: { events: ['life_lost'] },
    });
    expect(apiClient.calls).toContainEqual({
      method: 'createWaterLog',
      payload: expect.objectContaining({
        volume_ml: 250,
        container: 'cup',
        drink: 'water',
      }),
    });
    expect(apiClient.pet.pending_events).toEqual([]);
    expect(apiClient.pet.state).toBe('happy');
  });

  it('shows gentle Premium pause notice and lets user dismiss to Home', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        state: 'tired',
        lives: 1,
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
        <LifeLostScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('life-lost-subtitle')).toHaveTextContent(
      /Ainda resta 1 vida/,
    );

    await fireEvent.press(screen.getByTestId('life-lost-pause-button'));
    expect(screen.getByTestId('life-lost-pause-notice')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('life-lost-go-home-button'));
    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
    expect(apiClient.calls).toContainEqual({
      method: 'ackPetEvents',
      payload: { events: ['life_lost'] },
    });
  });

  it('shows error banner with Tentar de novo when loading pet fails', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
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
        <LifeLostScreen />
      </AppProviders>,
    );

    const retryButton = await screen.findByRole(
      'button',
      { name: 'Tentar de novo' },
      { timeout: 4000 },
    );
    expect(screen.getByTestId('life-lost-load-error')).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(retryButton);
    expect(await screen.findByTestId('life-lost-title')).toBeOnTheScreen();
  });
});
