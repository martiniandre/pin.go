import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';

import { GoalScreen } from '@/features/onboarding';
import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakeGoal,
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

describe('GoalScreen (Tela 4 Meta do dia)', () => {
  afterEach(async () => {
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('enforces 500 ml minimum and 4.000 ml safety cap notices, shows health banner, and saves PUT /v1/goal', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({ name: 'Pingo' }),
      initialGoal: buildFakeGoal({ goal_ml: 750, min_goal_ml: 500, safety_cap_ml: 4000 }),
    });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <GoalScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    expect(screen.getByText('PASSO 2 DE 3')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Sua meta do dia' })).toBeOnTheScreen();
    expect(screen.getByTestId('goal-health-banner')).toBeOnTheScreen();
    expect(screen.getByText('Copo')).toBeOnTheScreen();
    expect(screen.getByText('250 ml')).toBeOnTheScreen();
    expect(screen.getByText('Garrafa')).toBeOnTheScreen();
    expect(screen.getByText('500 ml')).toBeOnTheScreen();

    // Wait for initial goal query (750 ml)
    expect(await screen.findByText('750 ml')).toBeOnTheScreen();

    // Decrease to 500 ml -> shows min notice and disables decrease button
    await fireEvent.press(screen.getByTestId('goal-decrease-button'));
    expect(screen.getByTestId('goal-value-text')).toHaveTextContent('500 ml');
    expect(screen.getByTestId('goal-min-notice')).toBeOnTheScreen();
    expect(screen.getByTestId('goal-decrease-button')).toBeDisabled();

    // Increase up to 4.000 ml -> shows safety cap notice and disables increase button
    for (let i = 0; i < 14; i += 1) {
      await fireEvent.press(screen.getByTestId('goal-increase-button'));
    }
    expect(screen.getByTestId('goal-value-text')).toHaveTextContent('4.000 ml');
    expect(screen.getByTestId('goal-cap-notice')).toBeOnTheScreen();
    expect(screen.getByTestId('goal-increase-button')).toBeDisabled();

    // Step back to 3.750 ml and submit
    await fireEvent.press(screen.getByTestId('goal-decrease-button'));
    expect(screen.getByTestId('goal-value-text')).toHaveTextContent('3.750 ml');

    await fireEvent.press(screen.getByTestId('goal-continue-button'));

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
    expect(apiClient.calls).toContainEqual({
      method: 'updateGoal',
      payload: { goal_ml: 3750 },
    });
  });

  it('shows error with Tentar de novo on failure and succeeds on retry', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({ initialUser: user });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <GoalScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    await screen.findByText('2.000 ml');
    apiClient.simulatedError = new ApiError(0, 'NETWORK_ERROR', 'Offline');

    await fireEvent.press(screen.getByTestId('goal-continue-button'));
    expect(
      await screen.findByText('Sem conexão no momento. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(onNavigateToHome).toHaveBeenCalledTimes(1));
  });
});
