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
}

export interface EmailSignupRequest {
  email: string;
  password: string;
  display_name?: string | null;
  timezone?: string;
}

export interface EmailVerifyRequest {
  token: string;
}

export interface EmailVerifyResponse {
  email_verified: boolean;
}

export interface EmailLoginRequest {
  email: string;
  password: string;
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

export type ApiErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_ALREADY_EXISTS'
  | 'INVALID_OAUTH_TOKEN'
  | 'INVALID_VERIFICATION_TOKEN'
  | 'INVALID_REFRESH_TOKEN'
  | 'RATE_LIMITED'
  | 'ACCOUNT_DELETED'
  | 'MISSING_REQUIRED_CONSENTS'
  | 'UNAUTHORIZED'
  | 'VALIDATION_ERROR'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

export interface ApiErrorPayload {
  code: string;
  message: string;
}
