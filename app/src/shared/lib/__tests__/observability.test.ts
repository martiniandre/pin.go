import {
  FakeAnalyticsClient,
  FakeErrorReporter,
  sanitizeTelemetryProperties,
} from '../observability';

describe('Observability ports (Phase 6 - RF-90, RNF-22)', () => {
  it('strips all PII and hydration volume keys from analytics and error context', () => {
    const analytics = new FakeAnalyticsClient();
    const reporter = new FakeErrorReporter();

    analytics.capture('water_logged', {
      source: 'widget',
      email: 'user@example.com',
      display_name: 'Ana',
      volume_ml: 250,
      city: 'Sao Paulo',
    });

    expect(analytics.events).toEqual([
      {
        event: 'water_logged',
        properties: { source: 'widget' },
      },
    ]);

    reporter.captureException(new Error('Sync failed'), {
      screen: 'home',
      token: 'secret-token',
      total_ml: 1500,
    });

    expect(reporter.errors).toEqual([
      {
        message: 'Sync failed',
        context: { screen: 'home' },
      },
    ]);

    expect(sanitizeTelemetryProperties(undefined)).toEqual({});
    expect(
      sanitizeTelemetryProperties({
        screen: 'sign-in',
        id_token: 'secret-id-token',
        receipt_token: 'secret-receipt',
        leaked_email: 'contact@example.com',
        leaked_auth: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      }),
    ).toEqual({ screen: 'sign-in' });
  });
});
