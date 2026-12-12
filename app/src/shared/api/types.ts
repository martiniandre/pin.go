export type AuthProviderKind = 'apple' | 'google' | 'email';

export type ConsentDocument = 'terms_privacy' | 'hydration_data';

export interface ConsentRecord {
  id: string;
  document: ConsentDocument;
  version: string;
  accepted_at: string;
}

export interface ExportAccountSummary {
  id: string;
  auth_provider: AuthProviderKind;
  email: string | null;
  display_name: string | null;
  email_verified: boolean;
  timezone: string;
  city: string | null;
  created_at: string;
  deleted_at: string | null;
  deletion_scheduled_for: string | null;
}

export interface AccountProfileResponse extends ExportAccountSummary {
  has_required_consents: boolean;
  consents: ConsentRecord[];
}

export interface TokenPairResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface AuthSessionResponse extends TokenPairResponse {
  is_new_user: boolean;
  reactivation_canceled: boolean;
  user: AccountProfileResponse;
}

export interface OAuthLoginRequest {
  id_token: string;
  timezone?: string;
  terms_accepted?: boolean;
}

export interface EmailSignupRequest {
  email: string;
  password: string;
  display_name?: string | null;
  timezone?: string;
  terms_accepted?: boolean;
}

export interface EmailLoginRequest {
  email: string;
  password: string;
}

export type EmailOtpPurpose = 'login' | 'signup';

export interface EmailOtpRequest {
  email: string;
  purpose: EmailOtpPurpose;
  locale?: 'pt-BR' | 'en';
}

export interface EmailOtpRequestResponse {
  sent: boolean;
  expires_in_seconds: number;
}

export interface EmailOtpVerifyRequest {
  email: string;
  code: string;
  purpose: EmailOtpPurpose;
  display_name?: string | null;
  timezone?: string;
  terms_accepted?: boolean;
}

export type AuthMethodName = 'email' | 'google' | 'apple';

export interface AuthMethodsResponse {
  methods: AuthMethodName[];
}

export interface EmailLinkRequest {
  email: string;
  password: string;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetRequestResponse {
  accepted: boolean;
}

export interface PasswordResetConfirmRequest {
  token: string;
  new_password: string;
}

export interface PasswordResetConfirmResponse {
  reset: boolean;
}

export interface RefreshTokenRequest {
  refresh_token: string;
}

export interface LogoutRequest {
  refresh_token: string;
}

export interface LogoutResponse {
  revoked: boolean;
}

export interface ConsentSubmissionItem {
  document: ConsentDocument;
  version: '1.0' | string;
}

export interface ConsentSubmitRequest {
  consents: ConsentSubmissionItem[];
}

export interface ConsentListResponse {
  has_required_consents: boolean;
  consents: ConsentRecord[];
}

export interface AccountExportResponse {
  exported_at: string;
  account: ExportAccountSummary;
  consents: ConsentRecord[];
  pet: unknown | null;
  water_logs: unknown[];
  daily_goals: unknown[];
  container_presets: unknown[];
  reminders: unknown[];
  points_events: unknown[];
}

export interface AccountDeletionResponse {
  deleted_at: string;
  deletion_scheduled_for: string;
  grace_period_days: number;
}

export type PetColor = 'blue' | 'teal' | 'lilac' | 'orange';

export type PetState = 'happy' | 'tired' | 'sleepy' | 'fainted' | 'paused';

export type PetEvent = 'celebrate' | 'wake_up' | 'life_lost' | 'life_gained';

export interface PetTodaySummary {
  date: string;
  total_ml: number;
  goal_ml: number;
  logs: number;
  last_log_at: string | null;
  safety_cap_ml: number;
  safety_cap_reached: boolean;
}

export interface PetResponse {
  id: string;
  name: string;
  color: PetColor;
  scene?: PetScene;
  accessory?: PetAccessory;
  state: PetState;
  lives: number;
  max_lives: number;
  streak: number;
  days_to_next_life: number;
  points: number;
  pause_until: string | null;
  needs_setup: boolean;
  today: PetTodaySummary;
  pending_events: PetEvent[];
}

export interface PetUpdateRequest {
  name?: string;
  color?: PetColor;
}

export type ContainerKind = 'cup' | 'bottle' | 'custom';

export type DrinkKind = 'water' | 'tea' | 'coffee' | 'juice';

export type LogSource = 'tap' | 'widget' | 'shortcut';

export interface WaterLogItem {
  id: string;
  logged_at: string;
  volume_ml: number;
  container: ContainerKind;
  drink: DrinkKind;
  source: LogSource;
  created_at: string;
}

export interface WaterLogCreateRequest {
  id: string;
  logged_at: string;
  volume_ml: number;
  container: ContainerKind;
  drink: DrinkKind;
  source: LogSource;
}

export interface WaterLogCreateResponse {
  log: WaterLogItem;
  pet: PetResponse;
  events: PetEvent[];
  points_awarded: number;
  duplicate: boolean;
}

export interface WaterLogListResponse {
  items: WaterLogItem[];
}

export interface WaterLogUpdateRequest {
  logged_at?: string;
  volume_ml?: number;
  container?: ContainerKind;
  drink?: DrinkKind;
}

export interface WaterLogMutationResponse {
  log: WaterLogItem;
  pet: PetResponse;
}

export interface WaterLogDeleteResponse {
  deleted_id: string;
  pet: PetResponse;
}

export interface GoalResponse {
  goal_ml: number;
  min_goal_ml: number;
  safety_cap_ml: number;
  valid_from: string;
}

export interface GoalUpdateRequest {
  goal_ml: number;
}

export interface ContainerPresetItem {
  kind: ContainerKind;
  volume_ml: number;
  is_default: boolean;
}

export interface ContainerPresetsResponse {
  items: ContainerPresetItem[];
}

export interface ContainerPresetsUpdateRequest {
  items: ContainerPresetItem[];
}

export interface PetEventsAckRequest {
  events: PetEvent[];
}

export interface HistoryDayItem {
  date: string;
  total_ml: number;
  logs_count: number;
  goal_ml: number;
  has_log: boolean;
  goal_met: boolean;
  life_lost: boolean;
  is_today: boolean;
}

export interface HistoryResponse {
  days: number;
  goal_ml: number;
  logged_days_count: number;
  items: HistoryDayItem[];
  today_logs: WaterLogItem[];
}

export type ReminderKind = 'fixed' | 'interval' | 'smart';

export interface ReminderSettingsResponse {
  enabled: boolean;
  kind: ReminderKind;
  times: string[];
  interval_minutes: number;
  interval_start: string;
  interval_end: string;
  quiet_start: string;
  quiet_end: string;
  max_per_day: number;
  max_allowed_per_day: number;
}

export interface ReminderSettingsUpdateRequest {
  enabled?: boolean;
  kind?: ReminderKind;
  times?: string[];
  interval_minutes?: number;
  interval_start?: string;
  interval_end?: string;
  quiet_start?: string;
  quiet_end?: string;
  max_per_day?: number;
}

export type PushPlatform = 'ios' | 'android' | 'web';

export interface PushTokenRegisterRequest {
  token: string;
  platform: PushPlatform;
}

export interface PushTokenResponse {
  id: string;
  token: string;
  platform: PushPlatform;
  created_at: string;
}

export interface PushTokenDeleteResponse {
  deleted: boolean;
}

export interface AccountProfileUpdateRequest {
  timezone?: string;
  display_name?: string;
}

export type SubscriptionPlan = 'free' | 'monthly' | 'annual';
export type CheckoutPlan = 'monthly' | 'annual';
export type SubscriptionStatus = 'active' | 'canceled' | 'expired';
export type PaymentProviderName = 'apple' | 'google' | 'stripe' | 'fake';

export interface SubscriptionResponse {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  is_premium: boolean;
  provider: PaymentProviderName;
  expires_at: string | null;
}

export interface CheckoutRequest {
  plan: CheckoutPlan;
  provider?: PaymentProviderName;
}

export interface RestoreSubscriptionRequest {
  provider?: PaymentProviderName;
  receipt_token: string;
}

export interface PausePetRequest {
  days: 1 | 3 | 7;
}

export type PetScene = 'default' | 'beach' | 'forest' | 'night';
export type PetAccessory = 'none' | 'sunglasses' | 'hat' | 'scarf';

export interface PetCosmeticsUpdateRequest {
  scene?: PetScene;
  accessory?: PetAccessory;
}

export interface CityUpdateRequest {
  city: string | null;
}

export interface DashboardCalendarDay {
  day: number;
  date: string;
  status: 'logged' | 'missed' | 'future';
}

export interface DashboardPeriodStat {
  period: 'morning' | 'lunch' | 'afternoon' | 'evening';
  percentage: number;
}

export interface DashboardResponse {
  month: string;
  current_streak: number;
  best_streak: number;
  logged_days_in_month: number;
  elapsed_days_in_month: number;
  previous_month_delta: number;
  has_enough_data: boolean;
  calendar_days: DashboardCalendarDay[];
  periods: DashboardPeriodStat[];
  weakest_period: 'morning' | 'lunch' | 'afternoon' | 'evening' | null;
  weakest_weekday: number | null;
}

export type ApiErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_ALREADY_EXISTS'
  | 'INVALID_OAUTH_TOKEN'
  | 'INVALID_REFRESH_TOKEN'
  | 'INVALID_RESET_TOKEN'
  | 'INVALID_OTP_CODE'
  | 'PROVIDER_ALREADY_LINKED'
  | 'RATE_LIMITED'
  | 'ACCOUNT_DELETED'
  | 'MISSING_REQUIRED_CONSENTS'
  | 'PREMIUM_REQUIRED'
  | 'REMINDER_LIMIT_EXCEEDED'
  | 'UNAUTHORIZED'
  | 'VALIDATION_ERROR'
  | 'FUTURE_DATE'
  | 'RETRO_LIMIT'
  | 'GOAL_ABOVE_CAP'
  | 'GOAL_BELOW_MIN'
  | 'WATER_LOG_NOT_FOUND'
  | 'PET_NOT_FOUND'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

export interface ApiErrorPayload {
  code: string;
  message: string;
}
