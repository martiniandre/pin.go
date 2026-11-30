import { ApiError, type AccountApiClient } from './client';
import type {
  AccountDeletionResponse,
  AccountExportResponse,
  AccountProfileResponse,
  AuthSessionResponse,
  ConsentListResponse,
  ConsentRecord,
  ConsentSubmitRequest,
  EmailLoginRequest,
  EmailSignupRequest,
  EmailVerifyRequest,
  EmailVerifyResponse,
  LogoutRequest,
  LogoutResponse,
  OAuthLoginRequest,
  RefreshTokenRequest,
  TokenPairResponse,
} from './types';

export interface FakeAccountApiClientOptions {
  initialUser?: AccountProfileResponse | null;
  isNewUserOnOAuth?: boolean;
  reactivationCanceledOnLogin?: boolean;
  simulatedError?: ApiError | null;
  delayMs?: number;
}

const DEFAULT_CREATED_AT = '2026-11-30T02:14:50Z';

export function buildFakeUser(
  overrides: Partial<AccountProfileResponse> = {},
): AccountProfileResponse {
  const consents = overrides.consents ?? [];
  const hasRequired =
    overrides.has_required_consents ??
    (consents.some((item) => item.document === 'terms_privacy') &&
      consents.some((item) => item.document === 'hydration_data'));

  return {
    id: '2f4a7c8b-9e12-4c3d-a1b2-3c4d5e6f7a8b',
    auth_provider: 'email',
    email: 'pessoa@example.com',
    display_name: 'André',
    email_verified: true,
    timezone: 'America/Sao_Paulo',
    city: null,
    created_at: DEFAULT_CREATED_AT,
    deleted_at: null,
    deletion_scheduled_for: null,
    ...overrides,
    consents,
    has_required_consents: hasRequired,
  };
}

export function buildDefaultConsents(acceptedAt = '2026-11-30T02:15:10Z'): ConsentRecord[] {
  return [
    {
      id: '8a91c0d1-4f5a-4b6c-9d8e-1f2a3b4c5d6e',
      document: 'terms_privacy',
      version: '1.0',
      accepted_at: acceptedAt,
    },
    {
      id: '9b02d1e2-5a6b-4c7d-8e9f-2a3b4c5d6e7f',
      document: 'hydration_data',
      version: '1.0',
      accepted_at: acceptedAt,
    },
  ];
}

/**
 * In-memory deterministic fake client implementing AccountApiClient for Jest tests and offline previews.
 */
export class FakeAccountApiClient implements AccountApiClient {
  user: AccountProfileResponse | null;
  isNewUserOnOAuth: boolean;
  reactivationCanceledOnLogin: boolean;
  simulatedError: ApiError | null;
  delayMs: number;
  calls: { method: string; payload?: unknown }[] = [];

  private accessTokenCounter = 0;

  constructor(options: FakeAccountApiClientOptions = {}) {
    this.user = options.initialUser ?? null;
    this.isNewUserOnOAuth = options.isNewUserOnOAuth ?? false;
    this.reactivationCanceledOnLogin = options.reactivationCanceledOnLogin ?? false;
    this.simulatedError = options.simulatedError ?? null;
    this.delayMs = options.delayMs ?? 0;
  }

  private async maybeDelayOrThrow(): Promise<void> {
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    if (this.simulatedError) {
      throw this.simulatedError;
    }
  }

  private nextTokens(): TokenPairResponse {
    this.accessTokenCounter += 1;
    return {
      access_token: `fake_access_token_${this.accessTokenCounter}`,
      refresh_token: `fake_refresh_token_${this.accessTokenCounter}`,
      token_type: 'bearer',
      expires_in: 1800,
    };
  }

  async loginWithApple(request: OAuthLoginRequest): Promise<AuthSessionResponse> {
    this.calls.push({ method: 'loginWithApple', payload: request });
    await this.maybeDelayOrThrow();

    const isNewUser = this.isNewUserOnOAuth;
    const consents = isNewUser ? [] : buildDefaultConsents();
    this.user = buildFakeUser({
      auth_provider: 'apple',
      email: 'pessoa@privaterelay.appleid.com',
      display_name: isNewUser ? null : 'André',
      email_verified: true,
      timezone: request.timezone ?? 'America/Sao_Paulo',
      consents,
      has_required_consents: !isNewUser,
    });

    return {
      ...this.nextTokens(),
      is_new_user: isNewUser,
      reactivation_canceled: this.reactivationCanceledOnLogin,
      user: this.user,
    };
  }

  async loginWithGoogle(request: OAuthLoginRequest): Promise<AuthSessionResponse> {
    this.calls.push({ method: 'loginWithGoogle', payload: request });
    await this.maybeDelayOrThrow();

    const isNewUser = this.isNewUserOnOAuth;
    const consents = isNewUser ? [] : buildDefaultConsents();
    this.user = buildFakeUser({
      auth_provider: 'google',
      email: 'pessoa@gmail.com',
      display_name: isNewUser ? null : 'Ana',
      email_verified: true,
      timezone: request.timezone ?? 'America/Sao_Paulo',
      consents,
      has_required_consents: !isNewUser,
    });

    return {
      ...this.nextTokens(),
      is_new_user: isNewUser,
      reactivation_canceled: this.reactivationCanceledOnLogin,
      user: this.user,
    };
  }

  async signUpWithEmail(request: EmailSignupRequest): Promise<AuthSessionResponse> {
    this.calls.push({ method: 'signUpWithEmail', payload: request });
    await this.maybeDelayOrThrow();

    this.user = buildFakeUser({
      auth_provider: 'email',
      email: request.email,
      display_name: request.display_name ?? null,
      email_verified: false,
      timezone: request.timezone ?? 'America/Sao_Paulo',
      consents: [],
      has_required_consents: false,
    });

    return {
      ...this.nextTokens(),
      is_new_user: true,
      reactivation_canceled: false,
      user: this.user,
    };
  }

  async verifyEmail(request: EmailVerifyRequest): Promise<EmailVerifyResponse> {
    this.calls.push({ method: 'verifyEmail', payload: request });
    await this.maybeDelayOrThrow();

    if (this.user) {
      this.user = { ...this.user, email_verified: true };
    }
    return { email_verified: true };
  }

  async loginWithEmail(request: EmailLoginRequest): Promise<AuthSessionResponse> {
    this.calls.push({ method: 'loginWithEmail', payload: request });
    await this.maybeDelayOrThrow();

    const existing =
      this.user ??
      buildFakeUser({
        auth_provider: 'email',
        email: request.email,
        display_name: 'Ana',
        email_verified: true,
        consents: buildDefaultConsents(),
        has_required_consents: true,
      });

    this.user = {
      ...existing,
      email: request.email,
      deleted_at: null,
      deletion_scheduled_for: null,
    };

    return {
      ...this.nextTokens(),
      is_new_user: false,
      reactivation_canceled: this.reactivationCanceledOnLogin,
      user: this.user,
    };
  }

  async refresh(request: RefreshTokenRequest): Promise<TokenPairResponse> {
    this.calls.push({ method: 'refresh', payload: request });
    await this.maybeDelayOrThrow();
    return this.nextTokens();
  }

  async logout(request: LogoutRequest): Promise<LogoutResponse> {
    this.calls.push({ method: 'logout', payload: request });
    await this.maybeDelayOrThrow();
    return { revoked: true };
  }

  async getMe(): Promise<AccountProfileResponse> {
    this.calls.push({ method: 'getMe' });
    await this.maybeDelayOrThrow();
    if (!this.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication credentials were missing or invalid.');
    }
    return this.user;
  }

  async submitConsents(request: ConsentSubmitRequest): Promise<ConsentListResponse> {
    this.calls.push({ method: 'submitConsents', payload: request });
    await this.maybeDelayOrThrow();

    const acceptedAt = '2026-11-30T02:15:10Z';
    const records: ConsentRecord[] = request.consents.map((item, idx) => ({
      id: `consent-${idx + 1}`,
      document: item.document,
      version: item.version,
      accepted_at: acceptedAt,
    }));

    const hasRequired =
      records.some((item) => item.document === 'terms_privacy') &&
      records.some((item) => item.document === 'hydration_data');

    if (this.user) {
      this.user = {
        ...this.user,
        consents: records,
        has_required_consents: hasRequired,
      };
    }

    return {
      has_required_consents: hasRequired,
      consents: records,
    };
  }

  async exportAccount(): Promise<AccountExportResponse> {
    this.calls.push({ method: 'exportAccount' });
    await this.maybeDelayOrThrow();

    const currentUser =
      this.user ??
      buildFakeUser({
        consents: buildDefaultConsents(),
        has_required_consents: true,
      });

    return {
      exported_at: '2026-11-30T02:16:00Z',
      account: {
        id: currentUser.id,
        auth_provider: currentUser.auth_provider,
        email: currentUser.email,
        display_name: currentUser.display_name,
        email_verified: currentUser.email_verified,
        timezone: currentUser.timezone,
        city: currentUser.city,
        created_at: currentUser.created_at,
        deleted_at: currentUser.deleted_at,
        deletion_scheduled_for: currentUser.deletion_scheduled_for,
      },
      consents: currentUser.consents,
      pet: null,
      water_logs: [],
      daily_goals: [],
      container_presets: [],
      reminders: [],
      points_events: [],
    };
  }

  async deleteAccount(): Promise<AccountDeletionResponse> {
    this.calls.push({ method: 'deleteAccount' });
    await this.maybeDelayOrThrow();

    const deletedAt = '2026-11-30T02:20:00Z';
    const scheduledFor = '2026-12-30T02:20:00Z';

    if (this.user) {
      this.user = {
        ...this.user,
        deleted_at: deletedAt,
        deletion_scheduled_for: scheduledFor,
      };
    }

    return {
      deleted_at: deletedAt,
      deletion_scheduled_for: scheduledFor,
      grace_period_days: 30,
    };
  }
}
