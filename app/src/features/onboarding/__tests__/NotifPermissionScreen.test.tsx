import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { FakeAccountApiClient } from '@/shared/api/fakeClient';
import type { NotificationPermissionPort } from '@/shared/lib/notifications';
import { AppProviders } from '@/shared/providers/AppProviders';

import { NotifPermissionScreen } from '../screens/NotifPermissionScreen';

describe('NotifPermissionScreen (Screen 5)', () => {
  it('requests permission, registers push token, enables reminders, and completes', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-notif' });
    const registerSpy = jest.spyOn(apiClient, 'registerPushToken');
    const updateRemSpy = jest.spyOn(apiClient, 'updateReminders');
    const onComplete = jest.fn();

    const notificationPort: NotificationPermissionPort = {
      getStatus: jest.fn(async () => 'undetermined'),
      requestPermission: jest.fn(async () => ({
        status: 'granted' as const,
        pushToken: 'ExponentPushToken[test-1]',
      })),
      openSystemSettings: jest.fn(async () => undefined),
    };

    await render(
      <AppProviders
        apiClient={apiClient}
        notificationPort={notificationPort}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <NotifPermissionScreen onComplete={onComplete} />
      </AppProviders>,
    );

    expect(screen.getByText('PASSO 4 DE 4')).toBeTruthy();
    expect(screen.getByTestId('notif-example-card')).toBeTruthy();

    fireEvent.press(screen.getByTestId('notif-allow-button'));

    await waitFor(() => {
      expect(notificationPort.requestPermission).toHaveBeenCalledTimes(1);
      expect(registerSpy).toHaveBeenCalledWith(
        expect.objectContaining({ token: 'ExponentPushToken[test-1]' }),
      );
      expect(updateRemSpy).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }));
      expect(onComplete).toHaveBeenCalledTimes(1);
    });
  });

  it('allows skipping with Agora não and disables reminders', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-skip' });
    const updateRemSpy = jest.spyOn(apiClient, 'updateReminders');
    const onComplete = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <NotifPermissionScreen onComplete={onComplete} />
      </AppProviders>,
    );

    fireEvent.press(screen.getByTestId('notif-skip-button'));

    await waitFor(() => {
      expect(updateRemSpy).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
      expect(onComplete).toHaveBeenCalledTimes(1);
    });
  });
});
