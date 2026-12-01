import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';

import {
  HomeScreen,
  LogSheetModal,
  UNDO_TOAST_DURATION_MS,
  clearPendingLogs,
  enqueuePendingLog,
  getPendingLogs,
} from '@/features/water-log';
import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakePet,
  buildFakeUser,
} from '@/shared/api';
import i18n from '@/shared/i18n';
import { offlineStorage } from '@/shared/lib/offlineStorage';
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

describe('HomeScreen (Telas 6, 7, 8 e 11)', () => {
  beforeEach(() => {
    clearPendingLogs();
    offlineStorage.clearAll();
  });

  afterEach(async () => {
    await cleanup();
    jest.useRealTimers();
    clearPendingLogs();
    offlineStorage.clearAll();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('shows loading skeleton then error with Tentar de novo and recovers on retry', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({ state: 'tired', lives: 2, streak: 0 }),
      simulatedError: new ApiError(500, 'UNKNOWN_ERROR', 'Server unavailable'),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    expect(
      await screen.findByTestId('home-error-banner', undefined, { timeout: 4000 }),
    ).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(
      await screen.findByRole('header', { name: 'Pingo está cansado' }),
    ).toBeOnTheScreen();
  });

  it('logs cup optimistically immediately, shows 5s Undo toast, and reverts on Desfazer', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        name: 'Pingo',
        state: 'happy',
        lives: 3,
        streak: 4,
        today: {
          date: '2026-11-30',
          total_ml: 1250,
          goal_ml: 2000,
          logs: 4,
          last_log_at: '2026-11-30T14:10:00Z',
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    let resolveCreate!: () => void;
    const originalCreate = apiClient.createWaterLog.bind(apiClient);
    jest.spyOn(apiClient, 'createWaterLog').mockImplementation(
      (req) =>
        new Promise((resolve) => {
          resolveCreate = () => {
            void originalCreate(req).then(resolve);
          };
        }),
    );

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('home-today-total')).toHaveTextContent('1.250 ml');

    await fireEvent.press(screen.getByTestId('home-log-cup'));

    // Optimistic update visible immediately BEFORE server responds
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('1.500 ml');

    await act(async () => {
      resolveCreate();
    });

    expect(await screen.findByTestId('home-undo-toast')).toBeOnTheScreen();
    expect(screen.getByText('Copo de 250 ml registrado')).toBeOnTheScreen();
    expect(screen.getByTestId('home-added-badge')).toHaveTextContent('+250 ml');
    expect(screen.getByRole('header', { name: 'Pingo ficou feliz' })).toBeOnTheScreen();

    // Tap Desfazer -> calls DELETE /v1/water-logs/{id} and reverts total
    await fireEvent.press(screen.getByTestId('home-undo-button'));

    await waitFor(() =>
      expect(screen.getByTestId('home-today-total')).toHaveTextContent('1.250 ml'),
    );
    expect(screen.queryByTestId('home-undo-toast')).toBeNull();
  });

  it('auto-dismisses the Undo toast after 5 seconds', async () => {
    jest.useFakeTimers();
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          date: '2026-11-30',
          total_ml: 0,
          goal_ml: 2000,
          logs: 0,
          last_log_at: null,
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('home-log-cup')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('home-log-cup'));

    expect(await screen.findByTestId('home-undo-toast')).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(UNDO_TOAST_DURATION_MS);
    });

    expect(screen.queryByTestId('home-undo-toast')).toBeNull();
  });

  it('queues water log in MMKV when offline and syncs on Tentar de novo', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const now = new Date();
    const todayDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          date: todayDate,
          total_ml: 500,
          goal_ml: 2000,
          logs: 1,
          last_log_at: now.toISOString(),
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('home-today-total')).toHaveTextContent('500 ml');

    // Go offline before tapping Bottle
    apiClient.simulatedError = new ApiError(0, 'NETWORK_ERROR', 'Offline');
    await fireEvent.press(screen.getByTestId('home-log-bottle'));

    expect(screen.getByTestId('home-today-total')).toHaveTextContent('1.000 ml');
    expect(await screen.findByTestId('home-offline-banner')).toBeOnTheScreen();
    expect(getPendingLogs()).toHaveLength(1);

    // Go back online and tap retry on offline banner
    apiClient.simulatedError = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(getPendingLogs()).toHaveLength(0));
    expect(screen.queryByTestId('home-offline-banner')).toBeNull();
  });

  it('supports LogSheetModal with Ontem + Chá without changing today total', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const now = new Date();
    const todayDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          date: todayDate,
          total_ml: 500,
          goal_ml: 2000,
          logs: 1,
          last_log_at: now.toISOString(),
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('home-other-amount')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('home-other-amount'));

    expect(screen.getByTestId('log-sheet-modal')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('log-sheet-volume-300'));
    await fireEvent.press(screen.getByTestId('log-sheet-when-yesterday'));
    expect(screen.getByTestId('log-sheet-yesterday-hint')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('log-sheet-drink-tea'));
    await fireEvent.press(screen.getByTestId('log-sheet-submit'));

    await waitFor(() =>
      expect(apiClient.calls).toContainEqual({
        method: 'createWaterLog',
        payload: expect.objectContaining({
          volume_ml: 300,
          drink: 'tea',
        }),
      }),
    );
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('500 ml');
  });

  it('logs up to 4.000 ml without SafetyCapModal, opens SafetyCapModal above 4.000 ml, and logs only on confirm', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          ...buildFakePet().today,
          total_ml: 3750,
          goal_ml: 4000,
          logs: 15,
          last_log_at: '2026-11-30T18:00:00Z',
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('home-log-cup')).toBeOnTheScreen();

    // Reaching 4.000 ml exactly is allowed without safety cap modal
    await fireEvent.press(screen.getByTestId('home-log-cup'));
    expect(screen.queryByTestId('safety-cap-modal')).toBeNull();
    expect(await screen.findByTestId('home-today-total')).toHaveTextContent('4.000 ml');
    expect(screen.getByTestId('home-goal-chip')).toHaveTextContent('Meta do dia concluída');

    // Next tap exceeds 4.000 ml and opens SafetyCapModal
    await fireEvent.press(screen.getByTestId('home-log-cup'));
    expect(screen.getByTestId('safety-cap-modal')).toBeOnTheScreen();
    expect(screen.getByText('Já é bastante água por hoje')).toBeOnTheScreen();

    // Dismissing cancels the log
    await fireEvent.press(screen.getByTestId('safety-cap-dismiss'));
    expect(screen.queryByTestId('safety-cap-modal')).toBeNull();
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('4.000 ml');

    // Trigger again and confirm anyway
    await fireEvent.press(screen.getByTestId('home-log-cup'));
    await fireEvent.press(screen.getByTestId('safety-cap-confirm'));

    expect(await screen.findByTestId('home-today-total')).toHaveTextContent('4.250 ml');
  });

  it('shows custom toast copy and sends container custom for water logs from LogSheetModal', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          date: '2026-11-30',
          total_ml: 250,
          goal_ml: 2000,
          logs: 1,
          last_log_at: '2026-11-30T10:00:00Z',
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    await fireEvent.press(await screen.findByTestId('home-other-amount'));
    await fireEvent.press(screen.getByTestId('log-sheet-volume-300'));
    await fireEvent.press(screen.getByTestId('log-sheet-submit'));

    await waitFor(() =>
      expect(apiClient.calls).toContainEqual({
        method: 'createWaterLog',
        payload: expect.objectContaining({
          volume_ml: 300,
          container: 'custom',
          drink: 'water',
        }),
      }),
    );

    expect(await screen.findByTestId('home-undo-toast')).toHaveTextContent(
      /Registro de 300 ml salvo/,
    );
  });

  it('resets LogSheetModal internal selections and syncs defaultVolumeMl when reopened', async () => {
    const onSubmit = jest.fn();
    const onClose = jest.fn();

    const { rerender } = await render(
      <LogSheetModal
        visible
        defaultVolumeMl={250}
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );

    await fireEvent.press(screen.getByTestId('log-sheet-volume-300'));
    await fireEvent.press(screen.getByTestId('log-sheet-when-yesterday'));
    await fireEvent.press(screen.getByTestId('log-sheet-drink-coffee'));

    // Close modal and reopen with updated defaultVolumeMl
    await rerender(
      <LogSheetModal
        visible={false}
        defaultVolumeMl={250}
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );
    await rerender(
      <LogSheetModal
        visible
        defaultVolumeMl={500}
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );

    await fireEvent.press(screen.getByTestId('log-sheet-submit'));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        volume_ml: 500,
        container: 'custom',
        drink: 'water',
        isToday: true,
      }),
    );
  });

  it('enforces strict > safety cap and keeps +10 base points while suppressing +5 goal bonus above cap in FakeAccountApiClient', async () => {
    const baseToday = buildFakePet().today;
    const aboveCapClient = new FakeAccountApiClient({
      initialPet: buildFakePet({
        today: {
          ...baseToday,
          total_ml: 0,
          goal_ml: 2000,
          logs: 0,
          last_log_at: null,
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });
    const loggedAtNow = new Date().toISOString();

    const aboveCapResponse = await aboveCapClient.createWaterLog({
      id: '11111111-1111-4111-8111-111111111111',
      logged_at: loggedAtNow,
      volume_ml: 4500,
      container: 'custom',
      drink: 'water',
      source: 'tap',
    });

    expect(aboveCapResponse.pet.today.safety_cap_reached).toBe(true);
    expect(aboveCapResponse.points_awarded).toBe(10);

    const atCapClient = new FakeAccountApiClient({
      initialPet: buildFakePet({
        today: {
          ...baseToday,
          total_ml: 0,
          goal_ml: 4000,
          logs: 0,
          last_log_at: null,
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    const atCapResponse = await atCapClient.createWaterLog({
      id: '22222222-2222-4222-8222-222222222222',
      logged_at: loggedAtNow,
      volume_ml: 4000,
      container: 'custom',
      drink: 'water',
      source: 'tap',
    });

    expect(atCapResponse.pet.today.safety_cap_reached).toBe(false);
    expect(atCapResponse.points_awarded).toBe(15);
  });

  it('auto-syncs pre-existing MMKV pending logs on startup', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    enqueuePendingLog({
      id: '6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f',
      logged_at: new Date().toISOString(),
      volume_ml: 250,
      container: 'cup',
      drink: 'water',
      source: 'tap',
    });

    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          date: '2026-11-30',
          total_ml: 0,
          goal_ml: 2000,
          logs: 0,
          last_log_at: null,
          safety_cap_ml: 4000,
          safety_cap_reached: false,
        },
      }),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen />
      </AppProviders>,
    );

    await waitFor(() => expect(getPendingLogs()).toHaveLength(0));
  });

  it('triggers /life-lost when pet.pending_events includes life_lost without looping', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const onNavigateToLifeLost = jest.fn();
    const onNavigateToFainted = jest.fn();

    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: user,
            initialPet: buildFakePet({
              state: 'tired',
              lives: 2,
              pending_events: ['life_lost'],
            }),
          })
        }
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen
          onNavigateToLifeLost={onNavigateToLifeLost}
          onNavigateToFainted={onNavigateToFainted}
        />
      </AppProviders>,
    );

    await waitFor(() => expect(onNavigateToLifeLost).toHaveBeenCalledTimes(1));
    expect(onNavigateToFainted).not.toHaveBeenCalled();
  });

  it('triggers /fainted with priority over life_lost when pet.state is fainted', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const onNavigateToLifeLost = jest.fn();
    const onNavigateToFainted = jest.fn();

    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: user,
            initialPet: buildFakePet({
              state: 'fainted',
              lives: 0,
              pending_events: ['life_lost'],
            }),
          })
        }
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen
          onNavigateToLifeLost={onNavigateToLifeLost}
          onNavigateToFainted={onNavigateToFainted}
        />
      </AppProviders>,
    );

    await waitFor(() => expect(onNavigateToFainted).toHaveBeenCalledTimes(1));
    expect(onNavigateToLifeLost).not.toHaveBeenCalled();
  });

  it('shows welcoming return banner when returning from FaintedScreen wake-up', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });

    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: user,
            initialPet: buildFakePet({
              name: 'Pingo',
              state: 'happy',
              lives: 1,
            }),
          })
        }
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HomeScreen wokenUpFromFaint />
      </AppProviders>,
    );

    expect(await screen.findByTestId('home-welcome-back-banner')).toHaveTextContent(
      /O Pingo só precisava de um copo\. Que bom que você voltou\./,
    );
  });
});
