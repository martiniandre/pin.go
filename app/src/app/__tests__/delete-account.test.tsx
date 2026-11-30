import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import {
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakeUser,
} from '@/shared/api';
import type { SecureTokenStorage } from '@/shared/lib/secureStorage';
import { AppProviders } from '@/shared/providers/AppProviders';

import DeleteAccountRoute from '../delete-account';

const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    back: mockBack,
    push: jest.fn(),
    canGoBack: () => true,
  }),
}));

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

describe('DeleteAccountRoute navigation safety', () => {
  afterEach(async () => {
    await cleanup();
    mockReplace.mockReset();
    mockBack.mockReset();
  });

  it('navigates back to previous tab while authenticated and before deletion', async () => {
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
        <DeleteAccountRoute />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('delete-account-header-back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('replaces route with /(auth)/sign-in when Back is pressed while unauthenticated', async () => {
    await render(
      <AppProviders
        apiClient={new FakeAccountApiClient()}
        tokenStorage={createStorage()}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <DeleteAccountRoute />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('delete-account-header-back'));
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/sign-in');
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('replaces route with /(auth)/sign-in when Back is pressed after deletion completes', async () => {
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
        <DeleteAccountRoute />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('delete-account-checkbox'));
    await fireEvent.press(screen.getByTestId('delete-account-submit'));

    expect(await screen.findByTestId('delete-account-done')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('delete-account-done-header-back'));
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/sign-in');
    expect(mockBack).not.toHaveBeenCalled();
  });
});
