import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';

import { HISTORY_UNDO_TOAST_DURATION_MS, HistoryScreen } from '@/features/history';
import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakePet,
  buildFakeUser,
  type HistoryDayItem,
  type WaterLogItem,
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

function buildLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildTimestampToday(hours: number, minutes: number): string {
  const now = new Date();
  now.setHours(hours, minutes, 0, 0);
  return now.toISOString();
}

function buildSevenDayItemsWithMissedDay(todayDateStr: string): {
  items: HistoryDayItem[];
  missedDate: string;
} {
  const [y, m, d] = todayDateStr.split('-').map(Number);
  const anchor = new Date(y!, m! - 1, d!, 12, 0, 0, 0);
  const items: HistoryDayItem[] = [];
  let missedDate = '';

  for (let offset = 6; offset >= 0; offset -= 1) {
    const cursor = new Date(anchor.getTime());
    cursor.setDate(anchor.getDate() - offset);
    const iso = buildLocalDateString(cursor);
    const isMissed = offset === 4;
    if (isMissed) {
      missedDate = iso;
    }

    items.push({
      date: iso,
      total_ml: isMissed ? 0 : offset === 0 ? 750 : 1750,
      logs_count: isMissed ? 0 : 2,
      goal_ml: 2000,
      has_log: !isMissed,
      goal_met: false,
      life_lost: isMissed,
      is_today: offset === 0,
    });
  }

  return { items, missedDate };
}

describe('HistoryScreen (Tela 10)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('pt-BR');
  });

  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
  });

  it('renders 7-day chart with missed day marked, today logs, and meta caption', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const basePet = buildFakePet();
    const { items, missedDate } = buildSevenDayItemsWithMissedDay(basePet.today.date);
    const log1: WaterLogItem = {
      id: 'log-1',
      logged_at: buildTimestampToday(0, 15),
      volume_ml: 250,
      container: 'cup',
      drink: 'water',
      source: 'tap',
      created_at: buildTimestampToday(0, 15),
    };
    const log2: WaterLogItem = {
      id: 'log-2',
      logged_at: buildTimestampToday(0, 30),
      volume_ml: 500,
      container: 'bottle',
      drink: 'water',
      source: 'tap',
      created_at: buildTimestampToday(0, 30),
    };

    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          ...basePet.today,
          total_ml: 750,
          logs: 2,
          last_log_at: log2.logged_at,
        },
      }),
      initialWaterLogs: [log1, log2],
      initialHistoryItems: items,
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HistoryScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('history-logged-days-summary')).toHaveTextContent(
      '6 de 7 dias com registro',
    );
    expect(screen.getByText('meta 2.000 ml')).toBeOnTheScreen();
    expect(screen.getByTestId(`history-bar-missing-${missedDate}`)).toBeOnTheScreen();
    expect(screen.getByTestId(`history-bar-${missedDate}`)).toHaveProp(
      'accessibilityLabel',
      expect.stringContaining('sem registro'),
    );
    expect(screen.getByTestId('history-chart-caption')).toHaveTextContent(
      /ficou sem registro e custou uma vida/i,
    );
    expect(screen.getByTestId('history-today-header')).toHaveTextContent('Hoje · 750 ml');
    expect(screen.getByText('Copo · 250 ml')).toBeOnTheScreen();
    expect(screen.getByText('Garrafa · 500 ml')).toBeOnTheScreen();
  });

  it('renders guilt-free empty state when 0 of 7 days have logs', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const onNavigateToHome = jest.fn();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: user })}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HistoryScreen onNavigateToHome={onNavigateToHome} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('history-empty-state')).toBeOnTheScreen();
    expect(screen.getByTestId('history-logged-days-summary')).toHaveTextContent(
      '0 de 7 dias com registro',
    );
    expect(screen.getByText('Seu histórico começa com um copo')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('history-empty-home-button'));
    expect(onNavigateToHome).toHaveBeenCalledTimes(1);
  });

  it('loads 30-day scrollable history inline and opens consistency dashboard from its dedicated card', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const onNavigateToDashboard = jest.fn();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: user })}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HistoryScreen onNavigateToDashboard={onNavigateToDashboard} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('history-chart-card')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('history-tab-30d'));

    expect(onNavigateToDashboard).not.toHaveBeenCalled();
    expect(await screen.findByTestId('history-chart-scroll')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('history-dashboard-card'));
    expect(onNavigateToDashboard).toHaveBeenCalledTimes(1);
  });

  it('updates selected day detail when user taps a bar on the chart', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const basePet = buildFakePet();
    const { items, missedDate } = buildSevenDayItemsWithMissedDay(basePet.today.date);
    const loggedPastDay = items.find((item) => !item.is_today && item.has_log)!;

    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: user,
            initialPet: basePet,
            initialHistoryItems: items,
          })
        }
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HistoryScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('history-selected-day-detail')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId(`history-bar-${missedDate}`));
    expect(screen.getByTestId('history-selected-day-detail')).toHaveTextContent(
      /Sem registro neste dia/,
    );

    await fireEvent.press(screen.getByTestId(`history-bar-${loggedPastDay.date}`));
    expect(screen.getByTestId('history-selected-day-detail')).toHaveTextContent(
      /1\.750 ml · 2 registros/,
    );
  });

  it('deletes a today log optimistically and restores it with new UUID when Desfazer is tapped within 5s', async () => {
    jest.useFakeTimers();

    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const logToDelete: WaterLogItem = {
      id: 'log-delete-1',
      logged_at: buildTimestampToday(0, 10),
      volume_ml: 250,
      container: 'cup',
      drink: 'water',
      source: 'tap',
      created_at: buildTimestampToday(0, 10),
    };
    const basePet = buildFakePet();
    const apiClient = new FakeAccountApiClient({
      initialUser: user,
      initialPet: buildFakePet({
        today: {
          ...basePet.today,
          total_ml: 250,
          logs: 1,
          last_log_at: logToDelete.logged_at,
        },
      }),
      initialWaterLogs: [logToDelete],
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createMemoryStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <HistoryScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId(`history-log-row-${logToDelete.id}`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId(`history-delete-${logToDelete.id}`));

    expect(await screen.findByTestId('history-undo-toast')).toHaveTextContent(
      /Registro de 250 ml apagado/,
    );
    expect(screen.queryByTestId(`history-log-row-${logToDelete.id}`)).toBeNull();
    expect(apiClient.calls).toContainEqual({
      method: 'deleteWaterLog',
      payload: logToDelete.id,
    });

    // Undo recreates with a new UUID and preserves logged_at/volume_ml/container/drink
    await fireEvent.press(screen.getByTestId('history-undo-button'));

    await waitFor(() =>
      expect(apiClient.calls).toContainEqual({
        method: 'createWaterLog',
        payload: expect.objectContaining({
          logged_at: logToDelete.logged_at,
          volume_ml: 250,
          container: 'cup',
          drink: 'water',
        }),
      }),
    );

    const createCall = apiClient.calls.find((call) => call.method === 'createWaterLog');
    const createdPayload = createCall?.payload as { id: string } | undefined;
    expect(createdPayload?.id).toBeDefined();
    expect(createdPayload?.id).not.toBe(logToDelete.id);

    expect(screen.queryByTestId('history-undo-toast')).toBeNull();

    // Verify 5s auto-dismiss when not undone
    const restoredLog = apiClient.waterLogs[0]!;
    await fireEvent.press(await screen.findByTestId(`history-delete-${restoredLog.id}`));
    expect(await screen.findByTestId('history-undo-toast')).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(HISTORY_UNDO_TOAST_DURATION_MS);
    });
    expect(screen.queryByTestId('history-undo-toast')).toBeNull();
  });

  it('shows error banner with Tentar de novo and recovers when refetch succeeds', async () => {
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
        <HistoryScreen />
      </AppProviders>,
    );

    const retryButton = await screen.findByRole(
      'button',
      { name: 'Tentar de novo' },
      { timeout: 4000 },
    );
    expect(screen.getByTestId('history-error-banner')).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(retryButton);

    expect(await screen.findByTestId('history-chart-card')).toBeOnTheScreen();
  });
});
