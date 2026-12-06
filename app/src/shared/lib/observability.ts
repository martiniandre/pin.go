const FORBIDDEN_KEYS = new Set([
  'email',
  'to_email',
  'display_name',
  'name',
  'password',
  'new_password',
  'token',
  'access_token',
  'refresh_token',
  'id_token',
  'reset_token',
  'receipt_token',
  'authorization',
  'api_key',
  'secret',
  'x_admin_key',
  'volume_ml',
  'total_ml',
  'city',
  'latitude',
  'longitude',
]);

const EMAIL_VALUE_PATTERN = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const BEARER_VALUE_PATTERN = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/i;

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
    if (
      typeof value === 'string' &&
      (EMAIL_VALUE_PATTERN.test(value) || BEARER_VALUE_PATTERN.test(value))
    ) {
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

interface SentryModuleLike {
  init?: (options: { dsn: string; sendDefaultPii?: boolean }) => void;
  captureException?: (error: unknown, scope?: { extra?: Record<string, string | number | boolean> }) => void;
}

function loadSentryModule(): SentryModuleLike | null {
  if (process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@sentry/react-native') as SentryModuleLike;
  } catch {
    return null;
  }
}

export class SentryClientAdapter implements ErrorReporterPort {
  private readonly dsn: string | undefined;
  private initialized = false;
  private readonly loadModule: () => SentryModuleLike | null;

  constructor(options?: { dsn?: string; loadModule?: () => SentryModuleLike | null }) {
    this.dsn = options?.dsn ?? process.env.EXPO_PUBLIC_SENTRY_DSN;
    this.loadModule = options?.loadModule ?? loadSentryModule;
  }

  captureException(error: unknown, context?: TelemetryProperties): void {
    const clean = sanitizeTelemetryProperties(context);
    if (!this.dsn) {
      return;
    }
    const mod = this.loadModule();
    if (!mod) {
      return;
    }
    if (!this.initialized && mod.init) {
      mod.init({ dsn: this.dsn, sendDefaultPii: false });
      this.initialized = true;
    }
    mod.captureException?.(error, { extra: clean });
  }
}

export function createDefaultAnalyticsClient(distinctId = 'anonymous'): AnalyticsProviderPort {
  return new PostHogClientAdapter({
    apiKey: process.env.EXPO_PUBLIC_POSTHOG_API_KEY,
    host: process.env.EXPO_PUBLIC_POSTHOG_HOST,
    distinctId,
  });
}

export function createDefaultErrorReporter(): ErrorReporterPort {
  return new SentryClientAdapter();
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
