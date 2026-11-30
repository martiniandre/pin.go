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

import GoalRoute from '../(auth)/goal';
import PetNameRoute from '../(auth)/pet-name';
import SignInRoute from '../(auth)/sign-in';
import FaintedRoute from '../fainted';
import LifeLostRoute from '../life-lost';

jest.mock('expo-router', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Redirect: ({ href }: { href: string }) =>
      ReactActual.createElement(Text, { testID: 'auth-guard-redirect' }, href),
    useRouter: () => ({
      replace: jest.fn(),
      push: jest.fn(),
      back: jest.fn(),
      canGoBack: () => false,
    }),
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

describe('Auth onboarding route guards', () => {
  afterEach(async () => {
    await cleanup();
  });

  it('guards PetNameRoute for unauthenticated, needs_consent, loading, and authenticated states', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <PetNameRoute />
      </AppProviders>,
    );
    expect(screen.getByTestId('auth-guard-redirect')).toHaveTextContent('/(auth)/sign-in');
    await cleanup();

    const needsConsentUser = buildFakeUser({ has_required_consents: false, consents: [] });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: needsConsentUser })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user: needsConsentUser }}
      >
        <PetNameRoute />
      </AppProviders>,
    );
    expect(screen.getByTestId('auth-guard-redirect')).toHaveTextContent('/(auth)/terms');
    await cleanup();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'loading', user: null }}
      >
        <PetNameRoute />
      </AppProviders>,
    );
    const loading = screen.getByTestId('pet-name-loading');
    expect(loading).toBeOnTheScreen();
    expect(loading).toBeBusy();
    await cleanup();

    const fullUser = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: fullUser })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user: fullUser }}
      >
        <PetNameRoute />
      </AppProviders>,
    );
    expect(screen.getByTestId('pet-name-input')).toBeOnTheScreen();
  });

  it('guards GoalRoute for unauthenticated, needs_consent, loading, and authenticated states', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <GoalRoute />
      </AppProviders>,
    );
    expect(screen.getByTestId('auth-guard-redirect')).toHaveTextContent('/(auth)/sign-in');
    await cleanup();

    const needsConsentUser = buildFakeUser({ has_required_consents: false, consents: [] });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: needsConsentUser })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user: needsConsentUser }}
      >
        <GoalRoute />
      </AppProviders>,
    );
    expect(screen.getByTestId('auth-guard-redirect')).toHaveTextContent('/(auth)/terms');
    await cleanup();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'loading', user: null }}
      >
        <GoalRoute />
      </AppProviders>,
    );
    const loading = screen.getByTestId('goal-loading');
    expect(loading).toBeOnTheScreen();
    expect(loading).toBeBusy();
    await cleanup();

    const fullUser = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: fullUser })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user: fullUser }}
      >
        <GoalRoute />
      </AppProviders>,
    );
    expect(await screen.findByTestId('goal-continue-button')).toBeOnTheScreen();
  });

  it('routes SignInRoute based on session status and pet.needs_setup', async () => {
    const fullUser = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });

    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: fullUser,
            initialPet: buildFakePet({ needs_setup: true }),
          })
        }
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user: fullUser }}
      >
        <SignInRoute />
      </AppProviders>,
    );
    expect(await screen.findByTestId('auth-guard-redirect')).toHaveTextContent('/(auth)/pet-name');
    await cleanup();

    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: fullUser,
            initialPet: buildFakePet({ needs_setup: false }),
          })
        }
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user: fullUser }}
      >
        <SignInRoute />
      </AppProviders>,
    );
    expect(await screen.findByTestId('auth-guard-redirect')).toHaveTextContent('/(tabs)/home');
  });

  it('guards LifeLostRoute and FaintedRoute for session states', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <LifeLostRoute />
      </AppProviders>,
    );
    expect(screen.getByTestId('auth-guard-redirect')).toHaveTextContent('/(auth)/sign-in');
    await cleanup();

    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'loading', user: null }}
      >
        <FaintedRoute />
      </AppProviders>,
    );
    const loading = screen.getByTestId('fainted-route-loading');
    expect(loading).toBeOnTheScreen();
    expect(loading).toBeBusy();
    await cleanup();

    const fullUser = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    await render(
      <AppProviders
        apiClient={
          new FakeAccountApiClient({
            initialUser: fullUser,
            initialPet: buildFakePet({ state: 'fainted', lives: 0 }),
          })
        }
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user: fullUser }}
      >
        <FaintedRoute />
      </AppProviders>,
    );
    expect(await screen.findByTestId('fainted-title')).toBeOnTheScreen();
  });
});
