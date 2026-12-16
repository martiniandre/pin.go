import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { DashboardScreen } from '@/features/dashboard/screens/DashboardScreen';
import { PauseScreen } from '@/features/pause/screens/PauseScreen';
import { FakeAccountApiClient, buildDefaultConsents, buildFakeUser } from '@/shared/api';
import { AppProviders } from '@/shared/providers/AppProviders';

import { CosmeticsScreen } from '../screens/CosmeticsScreen';

function createAuthedUser() {
  return buildFakeUser({
    consents: buildDefaultConsents(),
    has_required_consents: true,
  });
}

describe('Unlocked v1 features (Dashboard, Pause, Cosmetics)', () => {
  it('renders Consistency Dashboard directly without any paywall', async () => {
    const user = createAuthedUser();
    const apiClient = new FakeAccountApiClient({ initialUser: user });

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <DashboardScreen onBack={jest.fn()} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('dashboard-share-button')).toBeOnTheScreen();
  });

  it('pauses the pet directly without requiring a subscription', async () => {
    const user = createAuthedUser();
    const apiClient = new FakeAccountApiClient({ initialUser: user });
    const onCompleted = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <PauseScreen onBack={jest.fn()} onCompleted={onCompleted} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('pause-days-7'));
    await fireEvent.press(screen.getByTestId('pause-submit-button'));

    await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
  });

  it('saves pet cosmetics directly without requiring a subscription', async () => {
    const user = createAuthedUser();
    const apiClient = new FakeAccountApiClient({ initialUser: user });

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <CosmeticsScreen onBack={jest.fn()} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('cosmetics-scene-beach'));
    await fireEvent.press(screen.getByTestId('cosmetics-accessory-sunglasses'));
    await fireEvent.press(screen.getByTestId('cosmetics-save-button'));

    expect(await screen.findByTestId('cosmetics-feedback-banner')).toBeOnTheScreen();
  });
});
