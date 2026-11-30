import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Share } from 'react-native';

import { DashboardScreen } from '@/features/dashboard';
import { PauseScreen } from '@/features/pause';
import { FakeAccountApiClient } from '@/shared/api/fakeClient';
import { AppProviders } from '@/shared/providers/AppProviders';

import { PaywallScreen } from '../screens/PaywallScreen';
import { PremiumActiveScreen } from '../screens/PremiumActiveScreen';

describe('Post-MVP Premium screens (Screens 17-20)', () => {
  it('allows switching plans and subscribing on PaywallScreen (Screen 17)', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-paywall' });
    const checkoutSpy = jest.spyOn(apiClient, 'checkoutSubscription');
    const onSubscribed = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <PaywallScreen onClose={jest.fn()} onSubscribed={onSubscribed} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('paywall-plan-monthly'));
    await fireEvent.press(screen.getByTestId('paywall-subscribe-button'));

    await waitFor(() => {
      expect(checkoutSpy).toHaveBeenCalledWith({ plan: 'monthly', provider: 'apple' });
      expect(onSubscribed).toHaveBeenCalledTimes(1);
    });
  });

  it('restores an existing purchase on PaywallScreen', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-restore' });
    const restoreSpy = jest.spyOn(apiClient, 'restoreSubscription');
    const onSubscribed = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <PaywallScreen onClose={jest.fn()} onSubscribed={onSubscribed} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('paywall-restore-button'));

    await waitFor(() => {
      expect(restoreSpy).toHaveBeenCalledWith(expect.objectContaining({ provider: 'apple' }));
      expect(onSubscribed).toHaveBeenCalledTimes(1);
    });
  });

  it('saves city name only (no coordinates) on PremiumActiveScreen (Screen 18)', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-active' });
    const updateCitySpy = jest.spyOn(apiClient, 'updateCity');
    const onGoHome = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <PremiumActiveScreen onGoHome={onGoHome} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('premium-active-city-button'));
    await fireEvent.changeText(screen.getByTestId('premium-city-input'), 'Curitiba');
    await fireEvent.press(screen.getByTestId('premium-city-save'));

    await waitFor(() => {
      expect(updateCitySpy).toHaveBeenCalledWith({ city: 'Curitiba' });
      expect(onGoHome).toHaveBeenCalledTimes(1);
    });
  });

  it('gates DashboardScreen behind Premium for free users (Screen 19)', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-dashboard-free' });
    const onRequirePremium = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <DashboardScreen onBack={jest.fn()} onRequirePremium={onRequirePremium} />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-error-banner')).toBeTruthy();
    });
  });

  it('renders KPIs, calendar, and share on DashboardScreen for Premium subscribers (Screen 19)', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-dashboard-pro' });
    await apiClient.checkoutSubscription({ plan: 'annual', provider: 'apple' });
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <DashboardScreen onBack={jest.fn()} onRequirePremium={jest.fn()} />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-share-button')).toBeTruthy();
    });

    await fireEvent.press(screen.getByTestId('dashboard-share-button'));
    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledTimes(1);
    });
    shareSpy.mockRestore();
  });

  it('redirects free users to paywall on PauseScreen (Screen 20)', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-pause-free' });
    const onRequirePremium = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <PauseScreen
          onBack={jest.fn()}
          onCompleted={jest.fn()}
          onRequirePremium={onRequirePremium}
        />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('pause-submit-button'));
    await waitFor(() => {
      expect(onRequirePremium).toHaveBeenCalledTimes(1);
    });
  });

  it('pauses and resumes pet for Premium subscribers on PauseScreen (Screen 20)', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-pause-pro' });
    await apiClient.checkoutSubscription({ plan: 'annual', provider: 'apple' });
    const pauseSpy = jest.spyOn(apiClient, 'pausePet');
    const unpauseSpy = jest.spyOn(apiClient, 'unpausePet');
    const onCompleted = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <PauseScreen
          onBack={jest.fn()}
          onCompleted={onCompleted}
          onRequirePremium={jest.fn()}
        />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('pause-days-7'));
    await fireEvent.press(screen.getByTestId('pause-submit-button'));

    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledWith({ days: 7 });
      expect(onCompleted).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(screen.getByTestId('pause-resume-button')).toBeTruthy();
    });

    await fireEvent.press(screen.getByTestId('pause-resume-button'));
    await waitFor(() => {
      expect(unpauseSpy).toHaveBeenCalledTimes(1);
    });
  });
});
