import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import {
  ApiError,
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakePet,
  buildFakeUser,
} from '@/shared/api';
import { SECURE_STORAGE_KEYS, type SecureTokenStorage } from '@/shared/lib/secureStorage';
import { AppProviders } from '@/shared/providers/AppProviders';

import IndexScreen from '../index';

const mockReplace = jest.fn();

jest.mock('expo-router', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Redirect: ({ href }: { href: string }) =>
      ReactActual.createElement(Text, { testID: 'mock-redirect' }, href),
    useRouter: () => ({
      replace: mockReplace,
      push: jest.fn(),
      back: jest.fn(),
      canGoBack: () => false,
    }),
  };
});

function createStorage(initial: Record<string, string> = {}): SecureTokenStorage {
  const store = new Map<string, string>(Object.entries(initial));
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

describe('IndexScreen', () => {
  afterEach(async () => {
    await cleanup();
    mockReplace.mockReset();
  });

  it('renders the pin.go brand name and SignInScreen when unauthenticated', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <IndexScreen />
      </AppProviders>,
    );

    expect(screen.getByText('pin.go')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continuar com Apple' })).toBeOnTheScreen();
  });

  it('renders accessible loading state while hydrating session', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'loading', user: null }}
      >
        <IndexScreen />
      </AppProviders>,
    );

    expect(screen.getByTestId('index-loading')).toBeOnTheScreen();
    expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  });

  it('renders TermsScreen when authenticated user is missing required consents', async () => {
    const userWithoutConsents = buildFakeUser({ has_required_consents: false, consents: [] });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: userWithoutConsents })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user: userWithoutConsents }}
      >
        <IndexScreen />
      </AppProviders>,
    );

    expect(screen.getByRole('header', { name: 'Antes de começar' })).toBeOnTheScreen();
  });

  it('redirects to /(tabs)/home when authenticated with required consents', async () => {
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
        <IndexScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('mock-redirect')).toHaveTextContent('/(tabs)/home');
  });

  it('redirects to /(auth)/pet-name when authenticated user still has pet.needs_setup = true', async () => {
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
        <IndexScreen />
      </AppProviders>,
    );

    expect(await screen.findByTestId('mock-redirect')).toHaveTextContent('/(auth)/pet-name');
  });

  it('shows recovery banner with Tentar de novo when fetching pet state fails', async () => {
    const fullUser = buildFakeUser({
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: fullUser,
      initialPet: buildFakePet({ needs_setup: false }),
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });

    await render(
      <AppProviders
        apiClient={apiClient}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'authenticated', user: fullUser }}
      >
        <IndexScreen />
      </AppProviders>,
    );

    const retryButton = await screen.findByRole(
      'button',
      { name: 'Tentar de novo' },
      { timeout: 4000 },
    );
    expect(screen.getByTestId('index-pet-error')).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(retryButton);

    expect(await screen.findByTestId('mock-redirect')).toHaveTextContent('/(tabs)/home');
  });

  it('shows offline recovery with Tentar de novo when startup hydration fails offline', async () => {
    const storage = createStorage({
      [SECURE_STORAGE_KEYS.accessToken]: 'stored-token',
      [SECURE_STORAGE_KEYS.refreshToken]: 'stored-refresh',
    });
    const apiClient = new FakeAccountApiClient({
      initialUser: buildFakeUser({
        has_required_consents: true,
        consents: buildDefaultConsents(),
      }),
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });

    await render(
      <AppProviders apiClient={apiClient} tokenStorage={storage}>
        <IndexScreen />
      </AppProviders>,
    );

    const retryButton = await screen.findByRole(
      'button',
      { name: 'Tentar de novo' },
      { timeout: 4000 },
    );
    expect(screen.getByTestId('index-hydration-error')).toBeOnTheScreen();

    apiClient.simulatedError = null;
    await fireEvent.press(retryButton);

    expect(await screen.findByTestId('mock-redirect')).toHaveTextContent('/(tabs)/home');
  });

  it('routes from TermsScreen to /(auth)/pet-name after accepting consents', async () => {
    const userWithoutConsents = buildFakeUser({ has_required_consents: false, consents: [] });
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient({ initialUser: userWithoutConsents })}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'needs_consent', user: userWithoutConsents }}
      >
        <IndexScreen />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('terms-checkbox-privacy'));
    await fireEvent.press(screen.getByTestId('terms-checkbox-hydration'));
    await fireEvent.press(screen.getByTestId('terms-continue-button'));

    expect(await screen.findByTestId('mock-redirect')).toHaveTextContent('/(auth)/pet-name');
  });
});
