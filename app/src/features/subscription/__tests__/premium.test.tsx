import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Linking, Share } from 'react-native';

import { DashboardScreen } from '@/features/dashboard';
import { PauseScreen } from '@/features/pause';
import { FakeAccountApiClient } from '@/shared/api/fakeClient';
import { AppProviders } from '@/shared/providers/AppProviders';

import { CosmeticsScreen } from '../screens/CosmeticsScreen';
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

    expect(screen.getByTestId('paywall-autorenew-notice')).toBeTruthy();
    expect(screen.getByTestId('paywall-terms-link')).toBeTruthy();
    expect(screen.getByTestId('paywall-privacy-link')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('paywall-plan-monthly'));
    await fireEvent.press(screen.getByTestId('paywall-subscribe-button'));

    await waitFor(() => {
      expect(checkoutSpy).toHaveBeenCalledWith({ plan: 'monthly', provider: 'apple' });
      expect(onSubscribed).toHaveBeenCalledTimes(1);
    });
  });

  it('renders dynamic localized store prices from billingPort when available', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-dynamic-prices' });
    const mockBillingPort = {
      resolveStoreProvider: () => 'google' as const,
      getPlanPrices: jest.fn(async () => ({
        annual: 'US$ 19.99/ano',
        monthly: 'US$ 2.99/mês',
      })),
      purchasePlan: jest.fn(async () => ({ provider: 'google' as const })),
      restorePurchases: jest.fn(async () => ({
        provider: 'google' as const,
        receiptToken: 'rc-user-1',
      })),
    };

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <PaywallScreen
          onClose={jest.fn()}
          onSubscribed={jest.fn()}
          billingPort={mockBillingPort}
        />
      </AppProviders>,
    );

    expect(await screen.findByText('US$ 19.99/ano')).toBeTruthy();
    expect(screen.getByText('US$ 2.99/mês')).toBeTruthy();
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

    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByTestId('premium-active-manage-store-button'));
    expect(openUrlSpy).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\//));
    openUrlSpy.mockRestore();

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

  it('gates CosmeticsScreen for free users and saves scene/accessory for Premium subscribers (RF-16)', async () => {
    const freeApi = new FakeAccountApiClient();
    const freeSession = await freeApi.loginWithApple({ id_token: 'apple-cosmetics-free' });
    const onRequirePremium = jest.fn();

    const first = await render(
      <AppProviders
        apiClient={freeApi}
        initialAuthSnapshot={{ status: 'authenticated', user: freeSession.user }}
      >
        <CosmeticsScreen onBack={jest.fn()} onRequirePremium={onRequirePremium} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('cosmetics-scene-beach'));
    await fireEvent.press(screen.getByTestId('cosmetics-save-button'));
    await waitFor(() => {
      expect(onRequirePremium).toHaveBeenCalledTimes(1);
    });
    await first.unmount();

    const proApi = new FakeAccountApiClient();
    const proSession = await proApi.loginWithApple({ id_token: 'apple-cosmetics-pro' });
    await proApi.checkoutSubscription({ plan: 'annual', provider: 'apple' });
    const updateCosmeticsSpy = jest.spyOn(proApi, 'updatePetCosmetics');

    await render(
      <AppProviders
        apiClient={proApi}
        initialAuthSnapshot={{ status: 'authenticated', user: proSession.user }}
      >
        <CosmeticsScreen onBack={jest.fn()} onRequirePremium={jest.fn()} />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('cosmetics-scene-night'));
    await fireEvent.press(screen.getByTestId('cosmetics-accessory-sunglasses'));
    await fireEvent.press(screen.getByTestId('cosmetics-save-button'));

    await waitFor(() => {
      expect(updateCosmeticsSpy).toHaveBeenCalledWith({
        scene: 'night',
        accessory: 'sunglasses',
      });
      expect(screen.getByTestId('cosmetics-feedback-banner')).toBeTruthy();
    });
  });
});
