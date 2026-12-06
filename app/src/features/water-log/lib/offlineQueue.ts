import { ApiError, isNetworkError, type AccountApiClient } from '@/shared/api/client';
import type { WaterLogCreateRequest, WaterLogCreateResponse } from '@/shared/api/types';
import { offlineStorage } from '@/shared/lib/offlineStorage';
import { generateUuid } from '@/shared/lib/uuid';

export const PENDING_WATER_LOGS_KEY = 'pingo.water_log.pending_queue';

export interface SyncPendingLogsResult {
  syncedCount: number;
  droppedCount: number;
  remainingCount: number;
  hadNetworkError: boolean;
  latestResponse: WaterLogCreateResponse | null;
  lastError: unknown | null;
}

/**
 * Generates a standard RFC 4122 UUID v4 on-device for idempotent water log creation (RF-24, RNF-06).
 */
export function generateLogId(): string {
  return generateUuid();
}

function isValidPendingLog(value: unknown): value is WaterLogCreateRequest {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.logged_at === 'string' &&
    typeof item.volume_ml === 'number' &&
    typeof item.container === 'string' &&
    typeof item.drink === 'string' &&
    typeof item.source === 'string'
  );
}

function writePendingLogs(items: WaterLogCreateRequest[]): void {
  if (items.length === 0) {
    offlineStorage.remove(PENDING_WATER_LOGS_KEY);
    return;
  }
  offlineStorage.set(PENDING_WATER_LOGS_KEY, JSON.stringify(items));
}

export function getPendingLogs(): WaterLogCreateRequest[] {
  const raw = offlineStorage.getString(PENDING_WATER_LOGS_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidPendingLog);
  } catch {
    return [];
  }
}

export function enqueuePendingLog(item: WaterLogCreateRequest): WaterLogCreateRequest[] {
  const current = getPendingLogs();
  if (current.some((existing) => existing.id === item.id)) {
    return current;
  }
  const next = [...current, item];
  writePendingLogs(next);
  return next;
}

export function removePendingLog(id: string): WaterLogCreateRequest[] {
  const current = getPendingLogs();
  const next = current.filter((item) => item.id !== id);
  writePendingLogs(next);
  return next;
}

export function clearPendingLogs(): void {
  offlineStorage.remove(PENDING_WATER_LOGS_KEY);
}

function isPermanentRejection(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false;
  }
  if (
    error.code === 'FUTURE_DATE' ||
    error.code === 'RETRO_LIMIT' ||
    error.code === 'VALIDATION_ERROR' ||
    error.code === 'GOAL_ABOVE_CAP' ||
    error.code === 'GOAL_BELOW_MIN'
  ) {
    return true;
  }
  return error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429;
}

let syncInFlight: Promise<SyncPendingLogsResult> | null = null;

async function runSyncPendingLogs(
  apiClient: Pick<AccountApiClient, 'createWaterLog'>,
): Promise<SyncPendingLogsResult> {
  const queue = getPendingLogs();
  let syncedCount = 0;
  let droppedCount = 0;
  let hadNetworkError = false;
  let latestResponse: WaterLogCreateResponse | null = null;
  let lastError: unknown | null = null;

  for (const item of queue) {
    try {
      const response = await apiClient.createWaterLog(item);
      removePendingLog(item.id);
      syncedCount += 1;
      latestResponse = response;
    } catch (error) {
      lastError = error;
      if (isNetworkError(error)) {
        hadNetworkError = true;
        break;
      }
      if (isPermanentRejection(error)) {
        removePendingLog(item.id);
        droppedCount += 1;
        continue;
      }
      break;
    }
  }

  return {
    syncedCount,
    droppedCount,
    remainingCount: getPendingLogs().length,
    hadNetworkError,
    latestResponse,
    lastError,
  };
}

/**
 * Flushes MMKV queued water logs FIFO under a single-flight lock so concurrent triggers
 * (e.g. HomeScreen + useWidgetSync) coalesce instead of sending duplicate POST bursts.
 */
export async function syncPendingLogs(
  apiClient: Pick<AccountApiClient, 'createWaterLog'>,
): Promise<SyncPendingLogsResult> {
  if (syncInFlight) {
    return syncInFlight;
  }

  const run = runSyncPendingLogs(apiClient).finally(() => {
    syncInFlight = null;
  });
  syncInFlight = run;
  return run;
}
