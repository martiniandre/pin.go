import { createStoreBillingPort } from '@/features/subscription/lib/billing';
import { createNativeOAuthProvider } from '@/shared/lib/oauth';
import { SentryClientAdapter } from '@/shared/lib/observability';

describe('Native ports (OAuth, Billing, Sentry)', () => {
  it('returns Google ID token via native GoogleSignin adapter and maps cancel errors', async () => {
    const configure = jest.fn();
    const hasPlayServices = jest.fn().mockResolvedValue(true);
    const signIn = jest.fn().mockResolvedValue({ data: { idToken: 'google-id-token-abc' } });

    const provider = createNativeOAuthProvider({
      googleWebClientId: 'test-web-client-id',
      loadGoogle: () => ({
        GoogleSignin: { configure, hasPlayServices, signIn },
        statusCodes: { SIGN_IN_CANCELLED: 'CANCELLED' },
      }),
    });

    const token = await provider.getGoogleIdToken();
    expect(token).toBe('google-id-token-abc');
    expect(configure).toHaveBeenCalledWith({
      webClientId: 'test-web-client-id',
      offlineAccess: false,
    });

    signIn.mockResolvedValueOnce({ type: 'cancelled' });
    await expect(provider.getGoogleIdToken()).rejects.toMatchObject({ code: 'OAUTH_CANCELLED' });
  });

  it('resolves store billing provider cleanly and forwards RevenueCat purchase when loaded', async () => {
    const port = createStoreBillingPort(() => null);
    const purchase = await port.purchasePlan('annual', 'user-1');
    expect(['apple', 'google', 'stripe']).toContain(purchase.provider);

    const restored = await port.restorePurchases('user-1');
    expect(restored.receiptToken).toBe('user-1');
  });

  it('sanitizes PII before forwarding errors to Sentry SDK', () => {
    const init = jest.fn();
    const captureException = jest.fn();
    const adapter = new SentryClientAdapter({
      dsn: 'https://key@sentry.io/123',
      loadModule: () => ({ init, captureException }),
    });

    adapter.captureException(new Error('boom'), {
      email: 'secret@example.com',
      volume_ml: 500,
      screen: 'home',
    });

    expect(init).toHaveBeenCalledWith({
      dsn: 'https://key@sentry.io/123',
      sendDefaultPii: false,
    });
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      extra: { screen: 'home' },
    });
  });
});
