import { cleanup, render, screen } from '@testing-library/react-native';
import React from 'react';

import {
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakePet,
  buildFakeUser,
} from '@/shared/api';
import type { SecureTokenStorage } from '@/shared/lib/secureStorage';
import { AppProviders } from '@/shared/providers/AppProviders';

import TabsLayout from '../_layout';

jest.mock('expo-router', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { Text, View } = jest.requireActual<typeof import('react-native')>('react-native');

  const MockTabs = ({ children }: { children: React.ReactNode }) =>
    ReactActual.createElement(View, { testID: 'mock-tabs' }, children);
  MockTabs.Screen = ({ name }: { name: string }) =>
    ReactActual.createElement(Text, { testID: `mock-tab-screen-${name}` }, name);

  return {
    Redirect: ({ href }: { href: string }) =>
      ReactActual.createElement(Text, { testID: 'tabs-redirect' }, href),
    Tabs: MockTabs,
  };
});

function createStorage(): SecureTokenStorage {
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

describe('TabsLayout session guard', () => {
  afterEach(async () => {
    await cleanup();
  });

  it('redirects to /(auth)/sign-in when unauthenticated', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <TabsLayout />
      </AppProviders>,
    );

    expect(screen.getByTestId('tabs-redirect')).toHaveTextContent('/(auth)/sign-in');
  });

  it('redirects to /(auth)/terms when needs_consent', async () => {
    const user = buildFakeUser({ has_required_consents: false, consents: [] });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: user })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user }}
      >
        <TabsLayout />
      </AppProviders>,
    );

    expect(screen.getByTestId('tabs-redirect')).toHaveTextContent('/(auth)/terms');
  });

  it('renders accessible loading indicator when session status is loading', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'loading', user: null }}
      >
        <TabsLayout />
      </AppProviders>,
    );

    const loading = screen.getByTestId('tabs-loading');
    expect(loading).toBeOnTheScreen();
    expect(loading).toBeBusy();
  });

  it('renders Tabs navigator when authenticated with required consents', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: user })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <TabsLayout />
      </AppProviders>,
    );

    expect(await screen.findByTestId('mock-tabs')).toBeOnTheScreen();
    expect(screen.getByTestId('mock-tab-screen-home')).toBeOnTheScreen();
    expect(screen.getByTestId('mock-tab-screen-history')).toBeOnTheScreen();
    expect(screen.getByTestId('mock-tab-screen-profile')).toBeOnTheScreen();
  });

  it('redirects to /(auth)/pet-name when authenticated user has pet.needs_setup = true', async () => {
    const user = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: user,
            initialPet: buildFakePet({ needs_setup: true }),
          })
        }
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <TabsLayout />
      </AppProviders>,
    );

    expect(await screen.findByTestId('tabs-redirect')).toHaveTextContent('/(auth)/pet-name');
  });
});
