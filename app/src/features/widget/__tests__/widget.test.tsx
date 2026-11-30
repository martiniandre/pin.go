import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { FakeAccountApiClient } from '@/shared/api/fakeClient';
import { AppProviders } from '@/shared/providers/AppProviders';

import { FakeWidgetBridge } from '../providers/nativeWidgetBridge';
import { FakeQuickActionsAdapter, buildDefaultQuickActions } from '../providers/quickActions';
import { WidgetGuideScreen } from '../screens/WidgetGuideScreen';

describe('Widget & Quick Actions (Phase 5)', () => {
  it('syncs snapshot and deduplicates pending widget taps via WidgetBridgePort', async () => {
    const bridge = new FakeWidgetBridge();
    await bridge.syncSnapshot({
      petName: 'Pingo',
      petColor: 'blue',
      petState: 'happy',
      lives: 3,
      maxLives: 4,
      todayMl: 1250,
      goalMl: 2000,
      defaultCupMl: 250,
      defaultBottleMl: 500,
      updatedAt: '2026-11-30T14:00:00Z',
    });

    const snap = await bridge.getSnapshot();
    expect(snap?.todayMl).toBe(1250);
    expect(bridge.reloadCount).toBe(1);

    await bridge.recordPendingTap({
      id: 'tap-1',
      container: 'cup',
      volumeMl: 250,
      loggedAt: '2026-11-30T14:05:00Z',
      source: 'widget',
    });
    await bridge.recordPendingTap({
      id: 'tap-1',
      container: 'cup',
      volumeMl: 250,
      loggedAt: '2026-11-30T14:05:00Z',
      source: 'widget',
    });

    const drained = await bridge.drainPendingTaps();
    expect(drained).toHaveLength(1);
    expect(await bridge.drainPendingTaps()).toHaveLength(0);
  });

  it('registers cup and bottle home-icon quick action shortcuts', async () => {
    const adapter = new FakeQuickActionsAdapter();
    const shortcuts = buildDefaultQuickActions({
      cupLabel: 'Registrar copo',
      bottleLabel: 'Registrar garrafa',
      cupMl: 250,
      bottleMl: 500,
    });
    await adapter.setShortcuts(shortcuts);
    const registered = await adapter.getRegisteredShortcuts();
    expect(registered.map((item) => item.id)).toEqual(['log_cup', 'log_bottle']);
    expect(registered[0]?.url).toContain('source=shortcut');
  });

  it('renders Screen 9 WidgetGuideScreen and logs water with source=widget on tap', async () => {
    const apiClient = new FakeAccountApiClient();
    const session = await apiClient.loginWithApple({ id_token: 'apple-widget' });
    const createSpy = jest.spyOn(apiClient, 'createWaterLog');

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'authenticated', user: session.user }}
      >
        <WidgetGuideScreen onBack={jest.fn()} />
      </AppProviders>,
    );

    expect(screen.getByTestId('widget-medium-preview')).toBeTruthy();
    expect(screen.getByTestId('widget-small-preview')).toBeTruthy();

    fireEvent.press(screen.getByTestId('widget-preview-cup'));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          container: 'cup',
          source: 'widget',
        }),
      );
      expect(screen.getByTestId('widget-logged-banner')).toBeTruthy();
    });
  });
});
