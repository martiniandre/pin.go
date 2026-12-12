import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { PasswordResetModal } from '@/features/onboarding/components/PasswordResetModal';
import { LoginMethodsModal } from '@/features/settings/components/LoginMethodsModal';
import {
  FakeAccountApiClient,
  buildDefaultConsents,
  buildFakeUser,
} from '@/shared/api';
import { AppProviders } from '@/shared/providers/AppProviders';

describe('Account linking & password recovery modals (RF-05)', () => {
  it('completes two-step password recovery flow via PasswordResetModal', async () => {
    const apiClient = new FakeAccountApiClient();
    const onResetComplete = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        initialAuthSnapshot={{ status: 'unauthenticated', user: null }}
      >
        <PasswordResetModal
          visible
          initialEmail="ana@example.com"
          onClose={jest.fn()}
          onResetComplete={onResetComplete}
        />
      </AppProviders>,
    );

    await fireEvent.press(screen.getByTestId('password-reset-request-submit'));
    expect(await screen.findByTestId('password-reset-token-input')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId('password-reset-token-input'), 'reset-code-123');
    await fireEvent.changeText(
      screen.getByTestId('password-reset-new-password-input'),
      'new-strong-password',
    );
    await fireEvent.press(screen.getByTestId('password-reset-confirm-submit'));

    await waitFor(() => expect(onResetComplete).toHaveBeenCalledWith('ana@example.com'));
  });

  it('displays account email without password form and links Google in LoginMethodsModal', async () => {
    const user = buildFakeUser({
      auth_provider: 'email',
      email: 'ana@gmail.com',
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });
    const apiClient = new FakeAccountApiClient({ initialUser: user });
    const onLinkedSuccess = jest.fn();

    await render(
      <AppProviders
        apiClient={apiClient}
        oauthProvider={{
          getAppleIdToken: jest.fn(async () => 'apple-token'),
          getGoogleIdToken: jest.fn(async () => 'google-token'),
        }}
        initialAuthSnapshot={{ status: 'authenticated', user }}
      >
        <LoginMethodsModal visible onClose={jest.fn()} onLinkedSuccess={onLinkedSuccess} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('linked-method-email')).toBeOnTheScreen();
    expect(screen.getByTestId('login-methods-email-info')).toBeOnTheScreen();
    expect(screen.queryByTestId('link-password-input')).toBeNull();

    await fireEvent.press(screen.getByTestId('link-google-button'));

    await waitFor(() => expect(onLinkedSuccess).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('linked-method-google')).toBeOnTheScreen();
  });
});
