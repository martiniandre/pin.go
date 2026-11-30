import {
  ApiError,
  HttpAccountApiClient,
  OAuthClientError,
  isNetworkError,
  mapErrorToTranslationKey,
} from '@/shared/api/client';
import {
  createSecureSessionTokenStore,
  type SecureTokenStorage,
} from '@/shared/lib/secureStorage';

function createMemoryTokenStorage(
  initial: Record<string, string> = {},
): SecureTokenStorage & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: jest.fn(async (key: string) => data.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      data.delete(key);
    }),
  };
}

function makeJsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('HttpAccountApiClient', () => {
  it('calls public auth endpoints with exact /v1 routes and handles error envelopes', async () => {
    const storage = createMemoryTokenStorage();
    const tokenStore = createSecureSessionTokenStore(storage);
    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/email/login')) {
        return makeJsonResponse(401, {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        });
      }
      return makeJsonResponse(200, { email_verified: true });
    });

    const client = new HttpAccountApiClient({
      baseUrl: 'https://api.pingo.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      tokenStore,
    });

    await expect(
      client.loginWithEmail({ email: 'ana@example.com', password: 'wrong-password' }),
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });

    // Public auth login must NOT trigger token refresh on 401.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.pingo.test/v1/auth/email/login');

    const verified = await client.verifyEmail({ token: 'verif_123' });
    expect(verified).toEqual({ email_verified: true });
    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://api.pingo.test/v1/auth/email/verify');
  });

  it('automatically refreshes tokens once on 401 across concurrent requests and updates SecureStore', async () => {
    const storage = createMemoryTokenStorage({
      'pingo.auth.access_token': 'expired-access',
      'pingo.auth.refresh_token': 'valid-refresh',
    });
    const tokenStore = createSecureSessionTokenStore(storage);

    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;

      if (url.endsWith('/v1/auth/refresh')) {
        return makeJsonResponse(200, {
          access_token: 'fresh-access',
          refresh_token: 'fresh-refresh',
          token_type: 'bearer',
          expires_in: 1800,
        });
      }

      if (authHeader === 'Bearer expired-access') {
        return makeJsonResponse(401, {
          code: 'UNAUTHORIZED',
          message: 'Expired token.',
        });
      }

      if (url.endsWith('/v1/me')) {
        return makeJsonResponse(200, {
          id: 'user-1',
          auth_provider: 'email',
          email: 'ana@example.com',
          display_name: 'Ana',
          email_verified: true,
          timezone: 'America/Sao_Paulo',
          city: null,
          created_at: '2026-11-30T02:14:50Z',
          deleted_at: null,
          deletion_scheduled_for: null,
          has_required_consents: true,
          consents: [],
        });
      }

      if (url.endsWith('/v1/me/export')) {
        return makeJsonResponse(200, {
          exported_at: '2026-11-30T02:16:00Z',
          account: {
            id: 'user-1',
            auth_provider: 'email',
            email: 'ana@example.com',
            display_name: 'Ana',
            email_verified: true,
            timezone: 'America/Sao_Paulo',
            city: null,
            created_at: '2026-11-30T02:14:50Z',
            deleted_at: null,
            deletion_scheduled_for: null,
          },
          consents: [],
          pet: null,
          water_logs: [],
          daily_goals: [],
          container_presets: [],
          reminders: [],
          points_events: [],
        });
      }

      return makeJsonResponse(404, { code: 'UNKNOWN_ERROR', message: 'Not found' });
    });

    const client = new HttpAccountApiClient({
      baseUrl: 'https://api.pingo.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      tokenStore,
    });

    const [me, exportData] = await Promise.all([client.getMe(), client.exportAccount()]);

    expect(me.id).toBe('user-1');
    expect(exportData.account.id).toBe('user-1');

    const refreshCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/v1/auth/refresh'),
    );
    expect(refreshCalls).toHaveLength(1);
    expect(storage.data.get('pingo.auth.access_token')).toBe('fresh-access');
    expect(storage.data.get('pingo.auth.refresh_token')).toBe('fresh-refresh');
  });

  it('clears SecureStore and notifies onSessionExpired when refresh fails with INVALID_REFRESH_TOKEN', async () => {
    const storage = createMemoryTokenStorage({
      'pingo.auth.access_token': 'expired-access',
      'pingo.auth.refresh_token': 'revoked-refresh',
    });
    const tokenStore = createSecureSessionTokenStore(storage);
    const onSessionExpired = jest.fn();

    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/refresh')) {
        return makeJsonResponse(401, {
          code: 'INVALID_REFRESH_TOKEN',
          message: 'Refresh token revoked.',
        });
      }
      return makeJsonResponse(401, {
        code: 'UNAUTHORIZED',
        message: 'Expired token.',
      });
    });

    const client = new HttpAccountApiClient({
      baseUrl: 'https://api.pingo.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      tokenStore,
      onSessionExpired,
    });

    await expect(client.getMe()).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_REFRESH_TOKEN',
    });

    expect(storage.data.get('pingo.auth.access_token')).toBeUndefined();
    expect(storage.data.get('pingo.auth.refresh_token')).toBeUndefined();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('clears SecureStore and calls onSessionExpired when the retried request after refresh still returns 401', async () => {
    const storage = createMemoryTokenStorage({
      'pingo.auth.access_token': 'expired-access',
      'pingo.auth.refresh_token': 'valid-refresh',
    });
    const tokenStore = createSecureSessionTokenStore(storage);
    const onSessionExpired = jest.fn();

    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/refresh')) {
        return makeJsonResponse(200, {
          access_token: 'rotated-still-rejected-access',
          refresh_token: 'rotated-refresh',
          token_type: 'bearer',
          expires_in: 1800,
        });
      }
      return makeJsonResponse(401, {
        code: 'UNAUTHORIZED',
        message: 'Still unauthorized.',
      });
    });

    const client = new HttpAccountApiClient({
      baseUrl: 'https://api.pingo.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      tokenStore,
      onSessionExpired,
    });

    await expect(client.getMe()).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });

    expect(storage.data.get('pingo.auth.access_token')).toBeUndefined();
    expect(storage.data.get('pingo.auth.refresh_token')).toBeUndefined();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('maps network errors to NETWORK_ERROR and preserves tokens in SecureStore when offline', async () => {
    const storage = createMemoryTokenStorage({
      'pingo.auth.access_token': 'valid-access',
      'pingo.auth.refresh_token': 'valid-refresh',
    });
    const tokenStore = createSecureSessionTokenStore(storage);
    const fetchMock = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });

    const client = new HttpAccountApiClient({
      baseUrl: 'https://api.pingo.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      tokenStore,
    });

    let caughtError: unknown;
    try {
      await client.getMe();
    } catch (error) {
      caughtError = error;
    }

    expect(isNetworkError(caughtError)).toBe(true);
    expect(mapErrorToTranslationKey(caughtError)).toBe('errors.NETWORK_ERROR');
    expect(storage.data.get('pingo.auth.access_token')).toBe('valid-access');
    expect(storage.data.get('pingo.auth.refresh_token')).toBe('valid-refresh');
  });

  it('maps all API and OAuth error codes to i18n keys', () => {
    const codes = [
      'INVALID_CREDENTIALS',
      'EMAIL_ALREADY_EXISTS',
      'INVALID_OAUTH_TOKEN',
      'INVALID_VERIFICATION_TOKEN',
      'INVALID_REFRESH_TOKEN',
      'RATE_LIMITED',
      'ACCOUNT_DELETED',
      'MISSING_REQUIRED_CONSENTS',
      'UNAUTHORIZED',
      'VALIDATION_ERROR',
      'FUTURE_DATE',
      'RETRO_LIMIT',
      'GOAL_ABOVE_CAP',
      'GOAL_BELOW_MIN',
      'WATER_LOG_NOT_FOUND',
      'PET_NOT_FOUND',
      'NETWORK_ERROR',
    ] as const;

    for (const code of codes) {
      expect(mapErrorToTranslationKey(new ApiError(400, code, 'err'))).toBe(`errors.${code}`);
    }

    expect(
      mapErrorToTranslationKey(new OAuthClientError('OAUTH_UNAVAILABLE', 'unavailable')),
    ).toBe('errors.OAUTH_UNAVAILABLE');
    expect(mapErrorToTranslationKey(new Error('unexpected'))).toBe('errors.UNKNOWN_ERROR');
  });

  it('calls Phase 2 pet, water-log, goal, and containers endpoints with Bearer auth', async () => {
    const storage = createMemoryTokenStorage({
      'pingo.auth.access_token': 'active-access',
      'pingo.auth.refresh_token': 'active-refresh',
    });
    const tokenStore = createSecureSessionTokenStore(storage);

    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      expect(authHeader).toBe('Bearer active-access');

      if (url.endsWith('/v1/pet') && method === 'GET') {
        return makeJsonResponse(200, { id: 'pet-1', name: 'Pingo', color: 'blue', state: 'happy' });
      }
      if (url.endsWith('/v1/pet') && method === 'PATCH') {
        return makeJsonResponse(200, { id: 'pet-1', name: 'Bolha', color: 'teal', state: 'happy' });
      }
      if (url.endsWith('/v1/water-logs') && method === 'POST') {
        return makeJsonResponse(201, { log: { id: 'log-1' }, pet: { id: 'pet-1' }, events: [], points_awarded: 10, duplicate: false });
      }
      if (url.includes('/v1/water-logs?') && method === 'GET') {
        return makeJsonResponse(200, { items: [] });
      }
      if (url.endsWith('/v1/water-logs/log-1') && method === 'PATCH') {
        return makeJsonResponse(200, { log: { id: 'log-1' }, pet: { id: 'pet-1' } });
      }
      if (url.endsWith('/v1/water-logs/log-1') && method === 'DELETE') {
        return makeJsonResponse(200, { deleted_id: 'log-1', pet: { id: 'pet-1' } });
      }
      if (url.endsWith('/v1/goal') && method === 'GET') {
        return makeJsonResponse(200, { goal_ml: 2000, min_goal_ml: 500, safety_cap_ml: 4000, valid_from: '2026-11-30' });
      }
      if (url.endsWith('/v1/goal') && method === 'PUT') {
        return makeJsonResponse(200, { goal_ml: 2500, min_goal_ml: 500, safety_cap_ml: 4000, valid_from: '2026-11-30' });
      }
      if (url.endsWith('/v1/containers')) {
        return makeJsonResponse(200, { items: [{ kind: 'cup', volume_ml: 250, is_default: true }] });
      }
      if (url.endsWith('/v1/pet/events/ack') && method === 'POST') {
        return makeJsonResponse(200, { id: 'pet-1', name: 'Pingo', color: 'blue', state: 'tired', pending_events: [] });
      }
      if (url.endsWith('/v1/history?days=7') && method === 'GET') {
        return makeJsonResponse(200, {
          days: 7,
          goal_ml: 2000,
          logged_days_count: 1,
          items: [],
          today_logs: [],
        });
      }
      if (url.endsWith('/v1/history?days=30') && method === 'GET') {
        return makeJsonResponse(403, {
          code: 'PREMIUM_REQUIRED',
          message: 'This feature requires an active Premium subscription.',
        });
      }

      return makeJsonResponse(404, { code: 'UNKNOWN_ERROR', message: 'Not found' });
    });

    const client = new HttpAccountApiClient({
      baseUrl: 'https://api.pingo.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      tokenStore,
    });

    await client.getPet();
    await client.updatePet({ name: 'Bolha', color: 'teal' });
    await client.ackPetEvents({ events: ['life_lost'] });
    await client.getHistory(7);
    await expect(client.getHistory(30)).rejects.toMatchObject({
      status: 403,
      code: 'PREMIUM_REQUIRED',
    });
    await client.createWaterLog({
      id: 'log-1',
      logged_at: '2026-11-30T15:00:00Z',
      volume_ml: 250,
      container: 'cup',
      drink: 'water',
      source: 'tap',
    });
    await client.listWaterLogs({ from: '2026-11-30T00:00:00Z' });
    await client.updateWaterLog('log-1', { volume_ml: 300 });
    await client.deleteWaterLog('log-1');
    await client.getGoal();
    await client.updateGoal({ goal_ml: 2500 });
    await client.getContainers();
    await client.updateContainers({
      items: [
        { kind: 'cup', volume_ml: 250, is_default: true },
        { kind: 'bottle', volume_ml: 500, is_default: false },
      ],
    });

    expect(fetchMock).toHaveBeenCalledTimes(13);
  });
});
