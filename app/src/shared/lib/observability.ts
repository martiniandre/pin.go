const FORBIDDEN_KEYS = new Set([
  'email',
  'display_name',
  'name',
  'password',
  'token',
  'access_token',
  'refresh_token',
  'volume_ml',
  'total_ml',
  'city',
  'latitude',
  'longitude',
]);

export type TelemetryProperties = Record<string, string | number | boolean | null | undefined>;

export function sanitizeTelemetryProperties(
  properties?: TelemetryProperties,
): Record<string, string | number | boolean> {
  if (!properties) {
    return {};
  }
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value === null || value === undefined) {
      continue;
    }
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

export interface AnalyticsProviderPort {
  capture(event: string, properties?: TelemetryProperties): void;
}

export interface ErrorReporterPort {
  captureException(error: unknown, context?: TelemetryProperties): void;
}

export class PostHogClientAdapter implements AnalyticsProviderPort {
  private readonly apiKey: string | undefined;
  private readonly host: string;
  private readonly distinctId: string;

  constructor(params: { apiKey?: string; host?: string; distinctId: string }) {
    this.apiKey = params.apiKey;
    this.host = (params.host ?? 'https://us.i.posthog.com').replace(/\/$/, '');
    this.distinctId = params.distinctId;
  }

  capture(event: string, properties?: TelemetryProperties): void {
    const clean = sanitizeTelemetryProperties(properties);
    if (!this.apiKey) {
      return;
    }
    void fetch(`${this.host}/capture/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: this.apiKey,
        event,
        distinct_id: this.distinctId,
        properties: clean,
      }),
    }).catch(() => undefined);
  }
}

export class SentryClientAdapter implements ErrorReporterPort {
  captureException(_error: unknown, context?: TelemetryProperties): void {
    // Sanitized hook ready for @sentry/react-native captureException in native release builds.
    sanitizeTelemetryProperties(context);
  }
}

export class FakeAnalyticsClient implements AnalyticsProviderPort {
  readonly events: { event: string; properties: Record<string, string | number | boolean> }[] = [];

  capture(event: string, properties?: TelemetryProperties): void {
    this.events.push({
      event,
      properties: sanitizeTelemetryProperties(properties),
    });
  }
}

export class FakeErrorReporter implements ErrorReporterPort {
  readonly errors: { message: string; context: Record<string, string | number | boolean> }[] = [];

  captureException(error: unknown, context?: TelemetryProperties): void {
    const message = error instanceof Error ? error.message : String(error);
    this.errors.push({
      message,
      context: sanitizeTelemetryProperties(context),
    });
  }
}
