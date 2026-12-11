import {
  createSecureSessionTokenStore,
  type SessionTokenStore,
} from '@/shared/lib/secureStorage';

import type {
  AccountDeletionResponse,
  AccountExportResponse,
  AccountProfileResponse,
  AccountProfileUpdateRequest,
  ApiErrorCode,
  ApiErrorPayload,
  AuthMethodsResponse,
  AuthSessionResponse,
  CheckoutRequest,
  CityUpdateRequest,
  ConsentListResponse,
  ConsentSubmitRequest,
  ContainerPresetsResponse,
  ContainerPresetsUpdateRequest,
  DashboardResponse,
  EmailLinkRequest,
  EmailLoginRequest,
  EmailOtpRequest,
  EmailOtpRequestResponse,
  EmailOtpVerifyRequest,
  EmailSignupRequest,
  GoalResponse,
  GoalUpdateRequest,
  HistoryResponse,
  LogoutRequest,
  LogoutResponse,
  OAuthLoginRequest,
  PasswordResetConfirmRequest,
  PasswordResetConfirmResponse,
  PasswordResetRequest,
  PasswordResetRequestResponse,
  PausePetRequest,
  PetCosmeticsUpdateRequest,
  PetEventsAckRequest,
  PetResponse,
  PetUpdateRequest,
  PushTokenDeleteResponse,
  PushTokenRegisterRequest,
  PushTokenResponse,
  RefreshTokenRequest,
  ReminderSettingsResponse,
  ReminderSettingsUpdateRequest,
  RestoreSubscriptionRequest,
  SubscriptionResponse,
  TokenPairResponse,
  WaterLogCreateRequest,
  WaterLogCreateResponse,
  WaterLogDeleteResponse,
  WaterLogListResponse,
  WaterLogMutationResponse,
  WaterLogUpdateRequest,
} from './types';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:8000';

export type { ApiErrorPayload };

const KNOWN_API_ERROR_CODES: readonly ApiErrorCode[] = [
  'INVALID_CREDENTIALS',
  'EMAIL_ALREADY_EXISTS',
  'INVALID_OAUTH_TOKEN',
  'INVALID_REFRESH_TOKEN',
  'INVALID_RESET_TOKEN',
  'INVALID_OTP_CODE',
  'PROVIDER_ALREADY_LINKED',
  'RATE_LIMITED',
  'ACCOUNT_DELETED',
  'MISSING_REQUIRED_CONSENTS',
  'PREMIUM_REQUIRED',
  'REMINDER_LIMIT_EXCEEDED',
  'UNAUTHORIZED',
  'VALIDATION_ERROR',
  'FUTURE_DATE',
  'RETRO_LIMIT',
  'GOAL_ABOVE_CAP',
  'GOAL_BELOW_MIN',
  'WATER_LOG_NOT_FOUND',
  'PET_NOT_FOUND',
  'NETWORK_ERROR',
  'UNKNOWN_ERROR',
];

// 65s timeout accommodates Render free-tier cold starts (~50s) without aborting login.
const REQUEST_TIMEOUT_MS = 65_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | string;

  constructor(status: number, code: ApiErrorCode | string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type OAuthErrorCode = 'OAUTH_UNAVAILABLE' | 'OAUTH_CANCELLED';

export class OAuthClientError extends Error {
  readonly code: OAuthErrorCode;

  constructor(code: OAuthErrorCode, message: string) {
    super(message);
    this.name = 'OAuthClientError';
    this.code = code;
  }
}

export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'NETWORK_ERROR';
}

export function mapErrorToTranslationKey(error: unknown): string {
  if (error instanceof OAuthClientError) {
    return `errors.${error.code}`;
  }
  if (error instanceof ApiError) {
    if ((KNOWN_API_ERROR_CODES as readonly string[]).includes(error.code)) {
      return `errors.${error.code}`;
    }
    return 'errors.UNKNOWN_ERROR';
  }
  return 'errors.UNKNOWN_ERROR';
}

export interface AccountApiClient {
  loginWithApple(request: OAuthLoginRequest): Promise<AuthSessionResponse>;
  loginWithGoogle(request: OAuthLoginRequest): Promise<AuthSessionResponse>;
  signUpWithEmail(request: EmailSignupRequest): Promise<AuthSessionResponse>;
  loginWithEmail(request: EmailLoginRequest): Promise<AuthSessionResponse>;
  requestEmailOtp(request: EmailOtpRequest): Promise<EmailOtpRequestResponse>;
  verifyEmailOtp(request: EmailOtpVerifyRequest): Promise<AuthSessionResponse>;
  refresh(request: RefreshTokenRequest): Promise<TokenPairResponse>;
  logout(request: LogoutRequest): Promise<LogoutResponse>;
  getAuthMethods(): Promise<AuthMethodsResponse>;
  linkEmailMethod(request: EmailLinkRequest): Promise<AuthMethodsResponse>;
  linkGoogleMethod(request: OAuthLoginRequest): Promise<AuthMethodsResponse>;
  linkAppleMethod(request: OAuthLoginRequest): Promise<AuthMethodsResponse>;
  requestPasswordReset(request: PasswordResetRequest): Promise<PasswordResetRequestResponse>;
  confirmPasswordReset(request: PasswordResetConfirmRequest): Promise<PasswordResetConfirmResponse>;
  getMe(): Promise<AccountProfileResponse>;
  updateAccountProfile(request: AccountProfileUpdateRequest): Promise<AccountProfileResponse>;
  submitConsents(request: ConsentSubmitRequest): Promise<ConsentListResponse>;
  exportAccount(): Promise<AccountExportResponse>;
  deleteAccount(): Promise<AccountDeletionResponse>;
  getPet(): Promise<PetResponse>;
  updatePet(request: PetUpdateRequest): Promise<PetResponse>;
  ackPetEvents(request: PetEventsAckRequest): Promise<PetResponse>;
  getHistory(days?: number): Promise<HistoryResponse>;
  createWaterLog(request: WaterLogCreateRequest): Promise<WaterLogCreateResponse>;
  listWaterLogs(params?: { from?: string; to?: string }): Promise<WaterLogListResponse>;
  updateWaterLog(id: string, request: WaterLogUpdateRequest): Promise<WaterLogMutationResponse>;
  deleteWaterLog(id: string): Promise<WaterLogDeleteResponse>;
  getGoal(): Promise<GoalResponse>;
  updateGoal(request: GoalUpdateRequest): Promise<GoalResponse>;
  getContainers(): Promise<ContainerPresetsResponse>;
  updateContainers(request: ContainerPresetsUpdateRequest): Promise<ContainerPresetsResponse>;
  getReminders(): Promise<ReminderSettingsResponse>;
  updateReminders(request: ReminderSettingsUpdateRequest): Promise<ReminderSettingsResponse>;
  registerPushToken(request: PushTokenRegisterRequest): Promise<PushTokenResponse>;
  deletePushToken(token: string): Promise<PushTokenDeleteResponse>;
  getSubscription(): Promise<SubscriptionResponse>;
  checkoutSubscription(request: CheckoutRequest): Promise<SubscriptionResponse>;
  restoreSubscription(request: RestoreSubscriptionRequest): Promise<SubscriptionResponse>;
  cancelSubscription(): Promise<SubscriptionResponse>;
  pausePet(request: PausePetRequest): Promise<PetResponse>;
  unpausePet(): Promise<PetResponse>;
  updatePetCosmetics(request: PetCosmeticsUpdateRequest): Promise<PetResponse>;
  updateCity(request: CityUpdateRequest): Promise<AccountProfileResponse>;
  getDashboard(month?: string): Promise<DashboardResponse>;
}

export type AppApiClient = AccountApiClient;

export interface HttpAccountApiClientOptions {
  baseUrl?: string;
  fetchFn?: typeof fetch;
  tokenStore?: SessionTokenStore;
  onSessionExpired?: () => void | Promise<void>;
}

interface RequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  requiresAuth?: boolean;
  optionalAuth?: boolean;
}

function fallbackCodeFromStatus(status: number): ApiErrorCode {
  if (status === 401) {
    return 'UNAUTHORIZED';
  }
  if (status === 422) {
    return 'VALIDATION_ERROR';
  }
  if (status === 429) {
    return 'RATE_LIMITED';
  }
  return 'UNKNOWN_ERROR';
}

function isTokenInvalidationError(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false;
  }
  return (
    error.code === 'INVALID_REFRESH_TOKEN' ||
    error.code === 'ACCOUNT_DELETED' ||
    error.status === 401 ||
    error.status === 403
  );
}

/**
 * Typed HTTP client for pin.go /v1 endpoints with Bearer auth, single-flight 401 refresh, and offline detection.
 */
export class HttpAccountApiClient implements AccountApiClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly tokenStore: SessionTokenStore;
  private readonly onSessionExpired?: () => void | Promise<void>;
  private refreshInFlight: Promise<TokenPairResponse> | null = null;

  constructor(options: HttpAccountApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? API_BASE_URL).replace(/\/$/, '');
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
    this.tokenStore = options.tokenStore ?? createSecureSessionTokenStore();
    this.onSessionExpired = options.onSessionExpired;
  }

  loginWithApple(request: OAuthLoginRequest): Promise<AuthSessionResponse> {
    return this.request<AuthSessionResponse>({
      method: 'POST',
      path: '/v1/auth/apple',
      body: request,
    });
  }

  loginWithGoogle(request: OAuthLoginRequest): Promise<AuthSessionResponse> {
    return this.request<AuthSessionResponse>({
      method: 'POST',
      path: '/v1/auth/google',
      body: request,
    });
  }

  signUpWithEmail(request: EmailSignupRequest): Promise<AuthSessionResponse> {
    return this.request<AuthSessionResponse>({
      method: 'POST',
      path: '/v1/auth/email/signup',
      body: request,
    });
  }

  loginWithEmail(request: EmailLoginRequest): Promise<AuthSessionResponse> {
    return this.request<AuthSessionResponse>({
      method: 'POST',
      path: '/v1/auth/email/login',
      body: request,
    });
  }

  requestEmailOtp(request: EmailOtpRequest): Promise<EmailOtpRequestResponse> {
    return this.request<EmailOtpRequestResponse>({
      method: 'POST',
      path: '/v1/auth/email/otp/request',
      body: request,
    });
  }

  verifyEmailOtp(request: EmailOtpVerifyRequest): Promise<AuthSessionResponse> {
    return this.request<AuthSessionResponse>({
      method: 'POST',
      path: '/v1/auth/email/otp/verify',
      body: request,
    });
  }

  refresh(request: RefreshTokenRequest): Promise<TokenPairResponse> {
    return this.request<TokenPairResponse>({
      method: 'POST',
      path: '/v1/auth/refresh',
      body: request,
    });
  }

  logout(request: LogoutRequest): Promise<LogoutResponse> {
    return this.request<LogoutResponse>({
      method: 'POST',
      path: '/v1/auth/logout',
      body: request,
      optionalAuth: true,
    });
  }

  getAuthMethods(): Promise<AuthMethodsResponse> {
    return this.request<AuthMethodsResponse>({
      method: 'GET',
      path: '/v1/auth/methods',
      requiresAuth: true,
    });
  }

  linkEmailMethod(request: EmailLinkRequest): Promise<AuthMethodsResponse> {
    return this.request<AuthMethodsResponse>({
      method: 'POST',
      path: '/v1/auth/link/email',
      body: request,
      requiresAuth: true,
    });
  }

  linkGoogleMethod(request: OAuthLoginRequest): Promise<AuthMethodsResponse> {
    return this.request<AuthMethodsResponse>({
      method: 'POST',
      path: '/v1/auth/link/google',
      body: request,
      requiresAuth: true,
    });
  }

  linkAppleMethod(request: OAuthLoginRequest): Promise<AuthMethodsResponse> {
    return this.request<AuthMethodsResponse>({
      method: 'POST',
      path: '/v1/auth/link/apple',
      body: request,
      requiresAuth: true,
    });
  }

  requestPasswordReset(request: PasswordResetRequest): Promise<PasswordResetRequestResponse> {
    return this.request<PasswordResetRequestResponse>({
      method: 'POST',
      path: '/v1/auth/password/reset-request',
      body: request,
    });
  }

  confirmPasswordReset(request: PasswordResetConfirmRequest): Promise<PasswordResetConfirmResponse> {
    return this.request<PasswordResetConfirmResponse>({
      method: 'POST',
      path: '/v1/auth/password/reset-confirm',
      body: request,
    });
  }

  getMe(): Promise<AccountProfileResponse> {
    return this.request<AccountProfileResponse>({
      method: 'GET',
      path: '/v1/me',
      requiresAuth: true,
    });
  }

  updateAccountProfile(request: AccountProfileUpdateRequest): Promise<AccountProfileResponse> {
    return this.request<AccountProfileResponse>({
      method: 'PATCH',
      path: '/v1/me',
      body: request,
      requiresAuth: true,
    });
  }

  submitConsents(request: ConsentSubmitRequest): Promise<ConsentListResponse> {
    return this.request<ConsentListResponse>({
      method: 'POST',
      path: '/v1/consents',
      body: request,
      requiresAuth: true,
    });
  }

  exportAccount(): Promise<AccountExportResponse> {
    return this.request<AccountExportResponse>({
      method: 'GET',
      path: '/v1/me/export',
      requiresAuth: true,
    });
  }

  deleteAccount(): Promise<AccountDeletionResponse> {
    return this.request<AccountDeletionResponse>({
      method: 'DELETE',
      path: '/v1/me',
      requiresAuth: true,
    });
  }

  getPet(): Promise<PetResponse> {
    return this.request<PetResponse>({
      method: 'GET',
      path: '/v1/pet',
      requiresAuth: true,
    });
  }

  updatePet(request: PetUpdateRequest): Promise<PetResponse> {
    return this.request<PetResponse>({
      method: 'PATCH',
      path: '/v1/pet',
      body: request,
      requiresAuth: true,
    });
  }

  ackPetEvents(request: PetEventsAckRequest): Promise<PetResponse> {
    return this.request<PetResponse>({
      method: 'POST',
      path: '/v1/pet/events/ack',
      body: request,
      requiresAuth: true,
    });
  }

  getHistory(days = 7): Promise<HistoryResponse> {
    return this.request<HistoryResponse>({
      method: 'GET',
      path: `/v1/history?days=${encodeURIComponent(String(days))}`,
      requiresAuth: true,
    });
  }

  createWaterLog(request: WaterLogCreateRequest): Promise<WaterLogCreateResponse> {
    return this.request<WaterLogCreateResponse>({
      method: 'POST',
      path: '/v1/water-logs',
      body: request,
      requiresAuth: true,
    });
  }

  listWaterLogs(params?: { from?: string; to?: string }): Promise<WaterLogListResponse> {
    const query = new URLSearchParams();
    if (params?.from) {
      query.set('from', params.from);
    }
    if (params?.to) {
      query.set('to', params.to);
    }
    const suffix = query.toString();
    return this.request<WaterLogListResponse>({
      method: 'GET',
      path: suffix ? `/v1/water-logs?${suffix}` : '/v1/water-logs',
      requiresAuth: true,
    });
  }

  updateWaterLog(id: string, request: WaterLogUpdateRequest): Promise<WaterLogMutationResponse> {
    return this.request<WaterLogMutationResponse>({
      method: 'PATCH',
      path: `/v1/water-logs/${encodeURIComponent(id)}`,
      body: request,
      requiresAuth: true,
    });
  }

  deleteWaterLog(id: string): Promise<WaterLogDeleteResponse> {
    return this.request<WaterLogDeleteResponse>({
      method: 'DELETE',
      path: `/v1/water-logs/${encodeURIComponent(id)}`,
      requiresAuth: true,
    });
  }

  getGoal(): Promise<GoalResponse> {
    return this.request<GoalResponse>({
      method: 'GET',
      path: '/v1/goal',
      requiresAuth: true,
    });
  }

  updateGoal(request: GoalUpdateRequest): Promise<GoalResponse> {
    return this.request<GoalResponse>({
      method: 'PUT',
      path: '/v1/goal',
      body: request,
      requiresAuth: true,
    });
  }

  getContainers(): Promise<ContainerPresetsResponse> {
    return this.request<ContainerPresetsResponse>({
      method: 'GET',
      path: '/v1/containers',
      requiresAuth: true,
    });
  }

  updateContainers(request: ContainerPresetsUpdateRequest): Promise<ContainerPresetsResponse> {
    return this.request<ContainerPresetsResponse>({
      method: 'PUT',
      path: '/v1/containers',
      body: request,
      requiresAuth: true,
    });
  }

  getReminders(): Promise<ReminderSettingsResponse> {
    return this.request<ReminderSettingsResponse>({
      method: 'GET',
      path: '/v1/reminders',
      requiresAuth: true,
    });
  }

  updateReminders(request: ReminderSettingsUpdateRequest): Promise<ReminderSettingsResponse> {
    return this.request<ReminderSettingsResponse>({
      method: 'PUT',
      path: '/v1/reminders',
      body: request,
      requiresAuth: true,
    });
  }

  registerPushToken(request: PushTokenRegisterRequest): Promise<PushTokenResponse> {
    return this.request<PushTokenResponse>({
      method: 'POST',
      path: '/v1/push-tokens',
      body: request,
      requiresAuth: true,
    });
  }

  deletePushToken(token: string): Promise<PushTokenDeleteResponse> {
    return this.request<PushTokenDeleteResponse>({
      method: 'DELETE',
      path: `/v1/push-tokens/${encodeURIComponent(token)}`,
      requiresAuth: true,
    });
  }

  getSubscription(): Promise<SubscriptionResponse> {
    return this.request<SubscriptionResponse>({
      method: 'GET',
      path: '/v1/subscription',
      requiresAuth: true,
    });
  }

  checkoutSubscription(request: CheckoutRequest): Promise<SubscriptionResponse> {
    return this.request<SubscriptionResponse>({
      method: 'POST',
      path: '/v1/subscription/checkout',
      body: request,
      requiresAuth: true,
    });
  }

  restoreSubscription(request: RestoreSubscriptionRequest): Promise<SubscriptionResponse> {
    return this.request<SubscriptionResponse>({
      method: 'POST',
      path: '/v1/subscription/restore',
      body: request,
      requiresAuth: true,
    });
  }

  cancelSubscription(): Promise<SubscriptionResponse> {
    return this.request<SubscriptionResponse>({
      method: 'POST',
      path: '/v1/subscription/cancel',
      requiresAuth: true,
    });
  }

  pausePet(request: PausePetRequest): Promise<PetResponse> {
    return this.request<PetResponse>({
      method: 'POST',
      path: '/v1/pet/pause',
      body: request,
      requiresAuth: true,
    });
  }

  unpausePet(): Promise<PetResponse> {
    return this.request<PetResponse>({
      method: 'DELETE',
      path: '/v1/pet/pause',
      requiresAuth: true,
    });
  }

  updatePetCosmetics(request: PetCosmeticsUpdateRequest): Promise<PetResponse> {
    return this.request<PetResponse>({
      method: 'PATCH',
      path: '/v1/pet/cosmetics',
      body: request,
      requiresAuth: true,
    });
  }

  updateCity(request: CityUpdateRequest): Promise<AccountProfileResponse> {
    return this.request<AccountProfileResponse>({
      method: 'PUT',
      path: '/v1/me/city',
      body: request,
      requiresAuth: true,
    });
  }

  getDashboard(month?: string): Promise<DashboardResponse> {
    return this.request<DashboardResponse>({
      method: 'GET',
      path: month ? `/v1/dashboard?month=${encodeURIComponent(month)}` : '/v1/dashboard',
      requiresAuth: true,
    });
  }

  private async request<T>(options: RequestOptions, hasRetried = false): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let tokens =
      options.requiresAuth || options.optionalAuth
        ? await this.tokenStore.getTokens()
        : null;

    if (options.requiresAuth) {
      if (!tokens?.accessToken) {
        if (tokens?.refreshToken && !hasRetried) {
          await this.performRefresh();
          return this.request<T>(options, true);
        }
        if (hasRetried) {
          await this.tokenStore.clearTokens();
          await this.onSessionExpired?.();
        }
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication credentials were missing.');
      }
      headers.Authorization = `Bearer ${tokens.accessToken}`;
    } else if (options.optionalAuth && tokens?.accessToken) {
      headers.Authorization = `Bearer ${tokens.accessToken}`;
    }

    let response: Response;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => {
          controller.abort();
        }, REQUEST_TIMEOUT_MS)
      : null;
    try {
      response = await this.fetchFn(`${this.baseUrl}${options.path}`, {
        method: options.method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed.');
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    }

    if (response.status === 401 && options.requiresAuth) {
      if (!hasRetried) {
        if (!tokens?.refreshToken) {
          tokens = await this.tokenStore.getTokens();
        }
        if (tokens?.refreshToken) {
          await this.performRefresh();
          return this.request<T>(options, true);
        }
      }
      await this.tokenStore.clearTokens();
      await this.onSessionExpired?.();
    }

    const parsedBody = await this.parseJsonSafely(response);

    if (!response.ok) {
      const payload = this.extractErrorPayload(parsedBody, response.status);
      if (response.status === 403 && payload.code === 'ACCOUNT_DELETED' && options.requiresAuth) {
        await this.tokenStore.clearTokens();
        await this.onSessionExpired?.();
      }
      throw new ApiError(response.status, payload.code, payload.message);
    }

    return parsedBody as T;
  }

  private async performRefresh(): Promise<TokenPairResponse> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = (async () => {
      const { refreshToken } = await this.tokenStore.getTokens();
      if (!refreshToken) {
        await this.tokenStore.clearTokens();
        await this.onSessionExpired?.();
        throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token missing.');
      }

      try {
        const pair = await this.refresh({ refresh_token: refreshToken });
        await this.tokenStore.setTokens({
          accessToken: pair.access_token,
          refreshToken: pair.refresh_token,
        });
        return pair;
      } catch (error) {
        if (isTokenInvalidationError(error)) {
          await this.tokenStore.clearTokens();
          await this.onSessionExpired?.();
        }
        throw error;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  private async parseJsonSafely(response: Response): Promise<unknown> {
    try {
      const text = await response.text();
      if (!text) {
        return null;
      }
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  }

  private extractErrorPayload(body: unknown, status: number): ApiErrorPayload {
    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>;
      const code =
        typeof record.code === 'string' && record.code.length > 0
          ? record.code
          : fallbackCodeFromStatus(status);
      const message =
        typeof record.message === 'string' && record.message.length > 0
          ? record.message
          : `Request failed with status ${status}`;
      return { code, message };
    }
    return {
      code: fallbackCodeFromStatus(status),
      message: `Request failed with status ${status}`,
    };
  }
}
