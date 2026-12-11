import { ApiError, type AccountApiClient } from './client';
import type {
  AccountDeletionResponse,
  AccountExportResponse,
  AccountProfileResponse,
  AccountProfileUpdateRequest,
  AuthMethodName,
  AuthMethodsResponse,
  AuthSessionResponse,
  CheckoutRequest,
  CityUpdateRequest,
  ConsentListResponse,
  ConsentRecord,
  ConsentSubmitRequest,
  ContainerPresetItem,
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
  HistoryDayItem,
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
  PetEvent,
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
  WaterLogItem,
  WaterLogListResponse,
  WaterLogMutationResponse,
  WaterLogUpdateRequest,
} from './types';

export interface FakeAccountApiClientOptions {
  initialUser?: AccountProfileResponse | null;
  initialPet?: PetResponse | null;
  initialGoal?: GoalResponse | null;
  initialContainers?: ContainerPresetItem[] | null;
  initialReminders?: ReminderSettingsResponse | null;
  initialWaterLogs?: WaterLogItem[];
  initialHistoryItems?: HistoryDayItem[];
  isNewUserOnOAuth?: boolean;
  reactivationCanceledOnLogin?: boolean;
  simulatedError?: ApiError | null;
  delayMs?: number;
}

const DEFAULT_CREATED_AT = '2026-11-30T02:14:50Z';
const DEFAULT_GOAL_ML = 2000;
const DEFAULT_MIN_GOAL_ML = 500;
const DEFAULT_SAFETY_CAP_ML = 4000;

function formatLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDateString(dateStr: string): Date {
  const [yearPart, monthPart, dayPart] = dateStr.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return new Date();
  }
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function buildFakeUser(
  overrides: Partial<AccountProfileResponse> = {},
): AccountProfileResponse {
  const consents = overrides.consents ?? [];
  const hasRequired =
    overrides.has_required_consents ??
    consents.some((item) => item.document === 'terms_privacy');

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
  ];
}

export function buildFakePet(overrides: Partial<PetResponse> = {}): PetResponse {
  const todayDate = formatLocalDateString(new Date());
  const defaultToday = {
    date: todayDate,
    total_ml: 0,
    goal_ml: DEFAULT_GOAL_ML,
    logs: 0,
    last_log_at: null,
    safety_cap_ml: DEFAULT_SAFETY_CAP_ML,
    safety_cap_reached: false,
  };

  return {
    id: 'a1b2c3d4-1111-4222-8333-444455556666',
    name: 'Pingo',
    color: 'blue',
    state: 'happy',
    lives: 3,
    max_lives: 4,
    streak: 4,
    days_to_next_life: 1,
    points: 420,
    pause_until: null,
    needs_setup: false,
    pending_events: [],
    ...overrides,
    today: {
      ...defaultToday,
      ...overrides.today,
    },
  };
}

export function buildFakeGoal(overrides: Partial<GoalResponse> = {}): GoalResponse {
  return {
    goal_ml: DEFAULT_GOAL_ML,
    min_goal_ml: DEFAULT_MIN_GOAL_ML,
    safety_cap_ml: DEFAULT_SAFETY_CAP_ML,
    valid_from: formatLocalDateString(new Date()),
    ...overrides,
  };
}

export function buildDefaultContainers(): ContainerPresetItem[] {
  return [
    { kind: 'cup', volume_ml: 250, is_default: true },
    { kind: 'bottle', volume_ml: 500, is_default: false },
  ];
}

export function buildFakeReminders(
  overrides: Partial<ReminderSettingsResponse> = {},
): ReminderSettingsResponse {
  return {
    enabled: true,
    kind: 'fixed',
    times: ['09:00', '11:30', '14:00', '16:30', '19:00'],
    interval_minutes: 120,
    interval_start: '09:00',
    interval_end: '20:00',
    quiet_start: '22:00',
    quiet_end: '08:00',
    max_per_day: 6,
    max_allowed_per_day: 6,
    ...overrides,
  };
}

function isValidTimeHHmm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * In-memory deterministic fake client implementing AccountApiClient for Jest tests and offline previews.
 */
export class FakeAccountApiClient implements AccountApiClient {
  user: AccountProfileResponse | null;
  pet: PetResponse;
  goal: GoalResponse;
  containers: ContainerPresetItem[];
  reminders: ReminderSettingsResponse;
  pushTokens: PushTokenResponse[] = [];
  waterLogs: WaterLogItem[];
  historyItemsOverride?: HistoryDayItem[];
  isNewUserOnOAuth: boolean;
  reactivationCanceledOnLogin: boolean;
  simulatedError: ApiError | null;
  delayMs: number;
  calls: { method: string; payload?: unknown }[] = [];

  private accessTokenCounter = 0;

  constructor(options: FakeAccountApiClientOptions = {}) {
    this.user = options.initialUser ?? null;
    this.pet = options.initialPet ?? buildFakePet();
    this.goal =
      options.initialGoal ??
      buildFakeGoal({
        goal_ml: this.pet.today.goal_ml,
        safety_cap_ml: this.pet.today.safety_cap_ml,
      });
    this.containers = options.initialContainers ?? buildDefaultContainers();
    this.reminders = options.initialReminders ?? buildFakeReminders();
    this.waterLogs = [...(options.initialWaterLogs ?? [])];
    this.historyItemsOverride = options.initialHistoryItems
      ? [...options.initialHistoryItems]
      : undefined;
    if (options.initialWaterLogs?.length && !options.initialPet?.today) {
      this.recomputePetToday();
    }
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

  private recomputePetToday(baseTotal = 0, baseLogs = 0): void {
    const todayDate = this.pet.today.date;
    const todaysLogs = this.waterLogs.filter(
      (item) => formatLocalDateString(new Date(item.logged_at)) === todayDate,
    );
    const totalMl =
      todaysLogs.length > 0
        ? todaysLogs.reduce((sum, item) => sum + item.volume_ml, 0)
        : baseTotal;
    const logsCount = todaysLogs.length > 0 ? todaysLogs.length : baseLogs;
    const latest = todaysLogs
      .slice()
      .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime())[0];

    this.pet = {
      ...this.pet,
      today: {
        ...this.pet.today,
        goal_ml: this.goal.goal_ml,
        safety_cap_ml: this.goal.safety_cap_ml,
        total_ml: totalMl,
        logs: logsCount,
        last_log_at: latest?.logged_at ?? (logsCount === 0 ? null : this.pet.today.last_log_at),
        safety_cap_reached: totalMl > this.goal.safety_cap_ml,
      },
    };
  }

  async loginWithApple(request: OAuthLoginRequest): Promise<AuthSessionResponse> {
    this.calls.push({ method: 'loginWithApple', payload: request });
    await this.maybeDelayOrThrow();

    const isNewUser = this.isNewUserOnOAuth;
    const consents = buildDefaultConsents();
    this.user = buildFakeUser({
      auth_provider: 'apple',
      email: 'pessoa@privaterelay.appleid.com',
      display_name: isNewUser ? null : 'André',
      email_verified: true,
      timezone: request.timezone ?? 'America/Sao_Paulo',
      consents,
      has_required_consents: true,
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
    const consents = buildDefaultConsents();
    this.user = buildFakeUser({
      auth_provider: 'google',
      email: 'pessoa@gmail.com',
      display_name: isNewUser ? null : 'Ana',
      email_verified: true,
      timezone: request.timezone ?? 'America/Sao_Paulo',
      consents,
      has_required_consents: true,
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
      email_verified: true,
      timezone: request.timezone ?? 'America/Sao_Paulo',
      consents: buildDefaultConsents(),
      has_required_consents: true,
    });

    return {
      ...this.nextTokens(),
      is_new_user: true,
      reactivation_canceled: false,
      user: this.user,
    };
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

  private linkedMethods = new Set<AuthMethodName>();

  private resolveMethods(): AuthMethodName[] {
    const methods = new Set<AuthMethodName>(this.linkedMethods);
    if (this.user?.auth_provider) {
      methods.add(this.user.auth_provider);
    }
    return (['email', 'google', 'apple'] as const).filter((item) => methods.has(item));
  }

  async getAuthMethods(): Promise<AuthMethodsResponse> {
    this.calls.push({ method: 'getAuthMethods' });
    await this.maybeDelayOrThrow();
    return { methods: this.resolveMethods() };
  }

  async linkEmailMethod(request: EmailLinkRequest): Promise<AuthMethodsResponse> {
    this.calls.push({ method: 'linkEmailMethod', payload: request });
    await this.maybeDelayOrThrow();
    this.linkedMethods.add('email');
    if (this.user) {
      this.user = { ...this.user, email: request.email };
    }
    return { methods: this.resolveMethods() };
  }

  async linkGoogleMethod(request: OAuthLoginRequest): Promise<AuthMethodsResponse> {
    this.calls.push({ method: 'linkGoogleMethod', payload: request });
    await this.maybeDelayOrThrow();
    this.linkedMethods.add('google');
    return { methods: this.resolveMethods() };
  }

  async linkAppleMethod(request: OAuthLoginRequest): Promise<AuthMethodsResponse> {
    this.calls.push({ method: 'linkAppleMethod', payload: request });
    await this.maybeDelayOrThrow();
    this.linkedMethods.add('apple');
    return { methods: this.resolveMethods() };
  }

  async requestPasswordReset(request: PasswordResetRequest): Promise<PasswordResetRequestResponse> {
    this.calls.push({ method: 'requestPasswordReset', payload: request });
    await this.maybeDelayOrThrow();
    return { accepted: true };
  }

  async requestEmailOtp(request: EmailOtpRequest): Promise<EmailOtpRequestResponse> {
    this.calls.push({ method: 'requestEmailOtp', payload: request });
    await this.maybeDelayOrThrow();
    return { sent: true, expires_in_seconds: 600 };
  }

  async verifyEmailOtp(request: EmailOtpVerifyRequest): Promise<AuthSessionResponse> {
    this.calls.push({ method: 'verifyEmailOtp', payload: request });
    await this.maybeDelayOrThrow();
    if (request.code.trim() === '000000') {
      throw new ApiError(401, 'INVALID_OTP_CODE', 'Invalid or expired verification code.');
    }
    const isNew = request.purpose === 'signup';
    const baseUser = buildFakeUser({
      auth_provider: 'email',
      email: request.email.trim(),
      display_name: request.display_name ?? 'Pingo User',
      timezone: request.timezone ?? 'America/Sao_Paulo',
      has_required_consents: true,
      consents: buildDefaultConsents(),
    });
    this.user = baseUser;
    this.accessTokenCounter += 1;
    return {
      access_token: `fake_access_token_${this.accessTokenCounter}`,
      refresh_token: `fake_refresh_token_${this.accessTokenCounter}`,
      token_type: 'bearer',
      expires_in: 1800,
      is_new_user: isNew,
      reactivation_canceled: !isNew && this.reactivationCanceledOnLogin,
      user: baseUser,
    };
  }

  async confirmPasswordReset(
    request: PasswordResetConfirmRequest,
  ): Promise<PasswordResetConfirmResponse> {
    this.calls.push({ method: 'confirmPasswordReset', payload: request });
    await this.maybeDelayOrThrow();
    if (request.token.trim().toLowerCase().startsWith('invalid')) {
      throw new ApiError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired password reset code.');
    }
    return { reset: true };
  }

  async getMe(): Promise<AccountProfileResponse> {
    this.calls.push({ method: 'getMe' });
    await this.maybeDelayOrThrow();
    if (!this.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication credentials were missing or invalid.');
    }
    return this.user;
  }

  async updateAccountProfile(
    request: AccountProfileUpdateRequest,
  ): Promise<AccountProfileResponse> {
    this.calls.push({ method: 'updateAccountProfile', payload: request });
    await this.maybeDelayOrThrow();
    if (!this.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication credentials were missing or invalid.');
    }

    this.user = {
      ...this.user,
      timezone: request.timezone !== undefined ? request.timezone.trim() : this.user.timezone,
      display_name:
        request.display_name !== undefined ? request.display_name.trim() : this.user.display_name,
    };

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

    const hasRequired = records.some((item) => item.document === 'terms_privacy');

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
      pet: this.pet,
      water_logs: this.waterLogs,
      daily_goals: [this.goal],
      container_presets: this.containers,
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

  async getPet(): Promise<PetResponse> {
    this.calls.push({ method: 'getPet' });
    await this.maybeDelayOrThrow();
    return this.pet;
  }

  async updatePet(request: PetUpdateRequest): Promise<PetResponse> {
    this.calls.push({ method: 'updatePet', payload: request });
    await this.maybeDelayOrThrow();

    const nextName = request.name !== undefined ? request.name.trim() : this.pet.name;
    if (!nextName || nextName.length > 20) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'Pet name must be 1 to 20 characters.');
    }

    this.pet = {
      ...this.pet,
      name: nextName,
      color: request.color ?? this.pet.color,
      needs_setup: false,
    };

    return this.pet;
  }

  async ackPetEvents(request: PetEventsAckRequest): Promise<PetResponse> {
    this.calls.push({ method: 'ackPetEvents', payload: request });
    await this.maybeDelayOrThrow();

    const ackSet = new Set(request.events);
    this.pet = {
      ...this.pet,
      pending_events: this.pet.pending_events.filter((event) => !ackSet.has(event)),
    };

    return this.pet;
  }

  async getHistory(days = 7): Promise<HistoryResponse> {
    this.calls.push({ method: 'getHistory', payload: { days } });
    await this.maybeDelayOrThrow();

    if (days > 7) {
      throw new ApiError(
        403,
        'PREMIUM_REQUIRED',
        'This feature requires an active Premium subscription.',
      );
    }

    const todayDate = this.pet.today.date;
    const anchorDate = parseLocalDateString(todayDate);
    const overrideByDate = new Map(
      (this.historyItemsOverride ?? []).map((item) => [item.date, item]),
    );

    const todayLogs = this.waterLogs
      .filter((item) => formatLocalDateString(new Date(item.logged_at)) === todayDate)
      .slice()
      .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime());

    const items: HistoryDayItem[] = [];
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const dayCursor = new Date(anchorDate.getTime());
      dayCursor.setDate(anchorDate.getDate() - offset);
      const isoDate = formatLocalDateString(dayCursor);
      const isToday = isoDate === todayDate;

      if (isToday) {
        items.push({
          date: isoDate,
          total_ml: this.pet.today.total_ml,
          logs_count: this.pet.today.logs,
          goal_ml: this.goal.goal_ml,
          has_log: this.pet.today.logs > 0,
          goal_met: this.pet.today.total_ml >= this.goal.goal_ml,
          life_lost: false,
          is_today: true,
        });
        continue;
      }

      const dayLogs = this.waterLogs.filter(
        (item) => formatLocalDateString(new Date(item.logged_at)) === isoDate,
      );
      if (dayLogs.length > 0) {
        const dayTotal = dayLogs.reduce((sum, item) => sum + item.volume_ml, 0);
        items.push({
          date: isoDate,
          total_ml: dayTotal,
          logs_count: dayLogs.length,
          goal_ml: this.goal.goal_ml,
          has_log: true,
          goal_met: dayTotal >= this.goal.goal_ml,
          life_lost: false,
          is_today: false,
        });
        continue;
      }

      const override = overrideByDate.get(isoDate);
      if (override) {
        items.push({ ...override, is_today: false });
      } else {
        items.push({
          date: isoDate,
          total_ml: 0,
          logs_count: 0,
          goal_ml: this.goal.goal_ml,
          has_log: false,
          goal_met: false,
          life_lost: false,
          is_today: false,
        });
      }
    }

    return {
      days,
      goal_ml: this.goal.goal_ml,
      logged_days_count: items.filter((item) => item.has_log).length,
      items,
      today_logs: todayLogs,
    };
  }

  async createWaterLog(request: WaterLogCreateRequest): Promise<WaterLogCreateResponse> {
    this.calls.push({ method: 'createWaterLog', payload: request });
    await this.maybeDelayOrThrow();

    const existing = this.waterLogs.find((item) => item.id === request.id);
    if (existing) {
      return {
        log: existing,
        pet: this.pet,
        events: [],
        points_awarded: 0,
        duplicate: true,
      };
    }

    const logDate = new Date(request.logged_at);
    const now = new Date();
    if (logDate.getTime() > now.getTime() + 5 * 60 * 1000) {
      throw new ApiError(422, 'FUTURE_DATE', 'Cannot log future timestamps.');
    }

    const createdLog: WaterLogItem = {
      id: request.id,
      logged_at: request.logged_at,
      volume_ml: request.volume_ml,
      container: request.container,
      drink: request.drink,
      source: request.source,
      created_at: now.toISOString(),
    };

    const prevWasFainted = this.pet.state === 'fainted';
    const prevLogsCount = this.pet.today.logs;
    const prevTotal = this.pet.today.total_ml;
    this.waterLogs = [createdLog, ...this.waterLogs];

    const isTodayLog = formatLocalDateString(logDate) === this.pet.today.date;
    const nextTotal = isTodayLog ? prevTotal + request.volume_ml : prevTotal;
    const nextLogs = isTodayLog ? prevLogsCount + 1 : prevLogsCount;
    const capReached = nextTotal > this.pet.today.safety_cap_ml;

    const earnedDailyLife =
      !prevWasFainted && isTodayLog && prevLogsCount === 0 && this.pet.lives < this.pet.max_lives;
    const nextLives = prevWasFainted
      ? 1
      : earnedDailyLife
        ? Math.min(this.pet.max_lives, this.pet.lives + 1)
        : this.pet.lives;

    const events: PetEvent[] = prevWasFainted
      ? ['wake_up']
      : earnedDailyLife
        ? ['life_gained', 'celebrate']
        : ['celebrate'];
    const firstLogBonus = isTodayLog && prevLogsCount === 0 ? 10 : 0;
    const goalReachedNow =
      isTodayLog &&
      prevTotal < this.pet.today.goal_ml &&
      nextTotal >= this.pet.today.goal_ml;
    const goalBonus = goalReachedNow && !capReached ? 5 : 0;
    const wakeUpBonus = prevWasFainted ? 5 : 0;
    const pointsAwarded = firstLogBonus + goalBonus + wakeUpBonus;

    this.pet = {
      ...this.pet,
      state: this.pet.state === 'paused' ? 'paused' : 'happy',
      lives: nextLives,
      days_to_next_life: nextLives >= this.pet.max_lives ? 0 : 1,
      streak: Math.max(1, this.pet.streak),
      points: this.pet.points + pointsAwarded,
      today: {
        ...this.pet.today,
        total_ml: nextTotal,
        logs: nextLogs,
        last_log_at: isTodayLog ? createdLog.logged_at : this.pet.today.last_log_at,
        safety_cap_reached: capReached,
      },
    };

    return {
      log: createdLog,
      pet: this.pet,
      events,
      points_awarded: pointsAwarded,
      duplicate: false,
    };
  }

  async listWaterLogs(params?: { from?: string; to?: string }): Promise<WaterLogListResponse> {
    this.calls.push({ method: 'listWaterLogs', payload: params });
    await this.maybeDelayOrThrow();

    let items = this.waterLogs.slice();
    if (params?.from) {
      const fromTime = new Date(params.from).getTime();
      items = items.filter((item) => new Date(item.logged_at).getTime() >= fromTime);
    }
    if (params?.to) {
      const toTime = new Date(params.to).getTime();
      items = items.filter((item) => new Date(item.logged_at).getTime() <= toTime);
    }
    items.sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime());

    return { items };
  }

  async updateWaterLog(
    id: string,
    request: WaterLogUpdateRequest,
  ): Promise<WaterLogMutationResponse> {
    this.calls.push({ method: 'updateWaterLog', payload: { id, ...request } });
    await this.maybeDelayOrThrow();

    const index = this.waterLogs.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new ApiError(404, 'WATER_LOG_NOT_FOUND', 'Water log not found.');
    }

    const current = this.waterLogs[index]!;
    const updated: WaterLogItem = {
      ...current,
      logged_at: request.logged_at ?? current.logged_at,
      volume_ml: request.volume_ml ?? current.volume_ml,
      container: request.container ?? current.container,
      drink: request.drink ?? current.drink,
    };
    this.waterLogs[index] = updated;
    this.recomputePetToday();

    return { log: updated, pet: this.pet };
  }

  async deleteWaterLog(id: string): Promise<WaterLogDeleteResponse> {
    this.calls.push({ method: 'deleteWaterLog', payload: id });
    await this.maybeDelayOrThrow();

    const existing = this.waterLogs.find((item) => item.id === id);
    if (!existing) {
      throw new ApiError(404, 'WATER_LOG_NOT_FOUND', 'Water log not found.');
    }

    const isToday = formatLocalDateString(new Date(existing.logged_at)) === this.pet.today.date;
    this.waterLogs = this.waterLogs.filter((item) => item.id !== id);
    const fallbackTotal = isToday
      ? Math.max(0, this.pet.today.total_ml - existing.volume_ml)
      : this.pet.today.total_ml;
    const fallbackLogs = isToday
      ? Math.max(0, this.pet.today.logs - 1)
      : this.pet.today.logs;

    this.recomputePetToday(fallbackTotal, fallbackLogs);

    if (this.pet.today.logs === 0 && this.pet.state === 'happy') {
      this.pet = {
        ...this.pet,
        state: 'tired',
      };
    }

    return {
      deleted_id: id,
      pet: this.pet,
    };
  }

  async getGoal(): Promise<GoalResponse> {
    this.calls.push({ method: 'getGoal' });
    await this.maybeDelayOrThrow();
    return this.goal;
  }

  async updateGoal(request: GoalUpdateRequest): Promise<GoalResponse> {
    this.calls.push({ method: 'updateGoal', payload: request });
    await this.maybeDelayOrThrow();

    if (request.goal_ml < this.goal.min_goal_ml) {
      throw new ApiError(422, 'GOAL_BELOW_MIN', 'Daily goal is below minimum.');
    }
    if (request.goal_ml > this.goal.safety_cap_ml) {
      throw new ApiError(422, 'GOAL_ABOVE_CAP', 'Daily hydration goal exceeds the safety cap.');
    }

    this.goal = {
      ...this.goal,
      goal_ml: request.goal_ml,
    };
    this.pet = {
      ...this.pet,
      today: {
        ...this.pet.today,
        goal_ml: request.goal_ml,
      },
    };

    return this.goal;
  }

  async getContainers(): Promise<ContainerPresetsResponse> {
    this.calls.push({ method: 'getContainers' });
    await this.maybeDelayOrThrow();
    return { items: this.containers };
  }

  async updateContainers(
    request: ContainerPresetsUpdateRequest,
  ): Promise<ContainerPresetsResponse> {
    this.calls.push({ method: 'updateContainers', payload: request });
    await this.maybeDelayOrThrow();
    this.containers = request.items;
    return { items: this.containers };
  }

  async getReminders(): Promise<ReminderSettingsResponse> {
    this.calls.push({ method: 'getReminders' });
    await this.maybeDelayOrThrow();
    return this.reminders;
  }

  async updateReminders(
    request: ReminderSettingsUpdateRequest,
  ): Promise<ReminderSettingsResponse> {
    this.calls.push({ method: 'updateReminders', payload: request });
    await this.maybeDelayOrThrow();

    if (request.kind === 'smart') {
      throw new ApiError(
        403,
        'PREMIUM_REQUIRED',
        'Smart reminders require an active Premium subscription.',
      );
    }

    const nextMaxPerDay = request.max_per_day ?? this.reminders.max_per_day;
    const nextTimes = request.times ?? this.reminders.times;
    if (nextMaxPerDay > 6 || nextTimes.length > 6) {
      throw new ApiError(
        422,
        'REMINDER_LIMIT_EXCEEDED',
        'A maximum of 6 daily reminders is allowed.',
      );
    }
    if (nextMaxPerDay < 1) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'max_per_day must be at least 1.');
    }

    const timeFields = [
      ...nextTimes,
      request.interval_start ?? this.reminders.interval_start,
      request.interval_end ?? this.reminders.interval_end,
      request.quiet_start ?? this.reminders.quiet_start,
      request.quiet_end ?? this.reminders.quiet_end,
    ];
    if (timeFields.some((item) => !isValidTimeHHmm(item))) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid HH:MM time format.');
    }

    this.reminders = {
      ...this.reminders,
      enabled: request.enabled ?? this.reminders.enabled,
      kind: request.kind ?? this.reminders.kind,
      times: nextTimes,
      interval_minutes: request.interval_minutes ?? this.reminders.interval_minutes,
      interval_start: request.interval_start ?? this.reminders.interval_start,
      interval_end: request.interval_end ?? this.reminders.interval_end,
      quiet_start: request.quiet_start ?? this.reminders.quiet_start,
      quiet_end: request.quiet_end ?? this.reminders.quiet_end,
      max_per_day: nextMaxPerDay,
    };

    return this.reminders;
  }

  async registerPushToken(request: PushTokenRegisterRequest): Promise<PushTokenResponse> {
    this.calls.push({ method: 'registerPushToken', payload: request });
    await this.maybeDelayOrThrow();

    const existing = this.pushTokens.find((item) => item.token === request.token);
    if (existing) {
      return existing;
    }

    const created: PushTokenResponse = {
      id: `push-${this.pushTokens.length + 1}`,
      token: request.token,
      platform: request.platform,
      created_at: new Date().toISOString(),
    };
    this.pushTokens.push(created);
    return created;
  }

  async deletePushToken(token: string): Promise<PushTokenDeleteResponse> {
    this.calls.push({ method: 'deletePushToken', payload: token });
    await this.maybeDelayOrThrow();

    const before = this.pushTokens.length;
    this.pushTokens = this.pushTokens.filter((item) => item.token !== token);
    return { deleted: this.pushTokens.length < before };
  }

  private subscription: SubscriptionResponse = {
    plan: 'free',
    status: 'expired',
    is_premium: false,
    provider: 'fake',
    expires_at: null,
  };

  async getSubscription(): Promise<SubscriptionResponse> {
    this.calls.push({ method: 'getSubscription' });
    await this.maybeDelayOrThrow();
    return this.subscription;
  }

  async checkoutSubscription(request: CheckoutRequest): Promise<SubscriptionResponse> {
    this.calls.push({ method: 'checkoutSubscription', payload: request });
    await this.maybeDelayOrThrow();
    this.subscription = {
      plan: request.plan,
      status: 'active',
      is_premium: true,
      provider: request.provider ?? 'apple',
      expires_at: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    };
    return this.subscription;
  }

  async restoreSubscription(request: RestoreSubscriptionRequest): Promise<SubscriptionResponse> {
    this.calls.push({ method: 'restoreSubscription', payload: request });
    await this.maybeDelayOrThrow();
    this.subscription = {
      plan: 'annual',
      status: 'active',
      is_premium: true,
      provider: request.provider ?? 'apple',
      expires_at: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    };
    return this.subscription;
  }

  async cancelSubscription(): Promise<SubscriptionResponse> {
    this.calls.push({ method: 'cancelSubscription' });
    await this.maybeDelayOrThrow();
    this.subscription = {
      ...this.subscription,
      plan: 'free',
      status: 'canceled',
      is_premium: false,
    };
    if (this.reminders.kind === 'smart') {
      this.reminders = { ...this.reminders, kind: 'fixed' };
    }
    return this.subscription;
  }

  async pausePet(request: PausePetRequest): Promise<PetResponse> {
    this.calls.push({ method: 'pausePet', payload: request });
    await this.maybeDelayOrThrow();
    if (!this.subscription.is_premium) {
      throw new ApiError(403, 'PREMIUM_REQUIRED', 'Premium required.');
    }
    const until = new Date(Date.now() + request.days * 86_400_000).toISOString().slice(0, 10);
    this.pet = { ...this.pet, state: 'paused', pause_until: until };
    return this.pet;
  }

  async unpausePet(): Promise<PetResponse> {
    this.calls.push({ method: 'unpausePet' });
    await this.maybeDelayOrThrow();
    this.pet = { ...this.pet, state: 'happy', pause_until: null };
    return this.pet;
  }

  async updatePetCosmetics(request: PetCosmeticsUpdateRequest): Promise<PetResponse> {
    this.calls.push({ method: 'updatePetCosmetics', payload: request });
    await this.maybeDelayOrThrow();
    if (!this.subscription.is_premium) {
      throw new ApiError(403, 'PREMIUM_REQUIRED', 'Premium required.');
    }
    this.pet = {
      ...this.pet,
      scene: request.scene ?? this.pet.scene ?? 'default',
      accessory: request.accessory ?? this.pet.accessory ?? 'none',
    };
    return this.pet;
  }

  async updateCity(request: CityUpdateRequest): Promise<AccountProfileResponse> {
    this.calls.push({ method: 'updateCity', payload: request });
    await this.maybeDelayOrThrow();
    if (!this.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not signed in.');
    }
    this.user = { ...this.user, city: request.city };
    return this.user;
  }

  async getDashboard(month?: string): Promise<DashboardResponse> {
    this.calls.push({ method: 'getDashboard', payload: month });
    await this.maybeDelayOrThrow();
    if (!this.subscription.is_premium) {
      throw new ApiError(403, 'PREMIUM_REQUIRED', 'Premium required.');
    }
    return {
      month: month ?? '2026-11',
      current_streak: this.pet.streak,
      best_streak: Math.max(this.pet.streak, 7),
      logged_days_in_month: 22,
      elapsed_days_in_month: 26,
      previous_month_delta: 4,
      has_enough_data: true,
      calendar_days: Array.from({ length: 30 }, (_, idx) => ({
        day: idx + 1,
        date: `2026-11-${String(idx + 1).padStart(2, '0')}`,
        status: idx >= 26 ? 'future' : idx % 6 === 2 ? 'missed' : 'logged',
      })),
      periods: [
        { period: 'morning', percentage: 92 },
        { period: 'lunch', percentage: 80 },
        { period: 'afternoon', percentage: 38 },
        { period: 'evening', percentage: 70 },
      ],
      weakest_period: 'afternoon',
      weakest_weekday: 5,
    };
  }
}
