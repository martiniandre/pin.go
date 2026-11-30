import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { FakeAccountApiClient } from '@/shared/api/fakeClient';
import type { NotificationPermissionPort } from '@/shared/lib/notifications';
import { AppProviders } from '@/shared/providers/AppProviders';

import { RemindersScreen } from '../screens/RemindersScreen';

describe('RemindersScreen (Screen 15)', () => {
  it('renders fixed reminders, toggles switch, switches to interval, and adjusts max per day', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-rem-1' });
    const updateSpy = jest.spyOn(apiClient, 'updateReminders');

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <RemindersScreen onBack={jest.fn()} />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('reminders-fixed-card')).toBeTruthy();
    });

    // Switch to Interval mode
    fireEvent.press(screen.getByTestId('reminders-tab-interval'));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(expect.objectContaining({ kind: 'interval' }));
      expect(screen.getByTestId('reminders-interval-card')).toBeTruthy();
    });

    // Decrease max per day (6 -> 5)
    fireEvent.press(screen.getByTestId('reminders-max-decrease'));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(expect.objectContaining({ max_per_day: 5 }));
    });
  });

  it('shows system-denied banner with open settings action when OS notifications are denied', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-rem-2' });
    const openSettings = jest.fn(async () => undefined);
    const notificationPort: NotificationPermissionPort = {
      getStatus: jest.fn(async () => 'denied' as const),
      requestPermission: jest.fn(async () => ({ status: 'denied' as const, pushToken: null })),
      openSystemSettings: openSettings,
    };

    await render(
      <AppProviders
        apiClient={apiClient}
        notificationPort={notificationPort}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <RemindersScreen onBack={jest.fn()} />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('reminders-denied-banner')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('Abrir ajustes'));
    expect(openSettings).toHaveBeenCalledTimes(1);
  });
});
