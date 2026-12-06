import {
  clearPendingLogs,
  enqueuePendingLog,
  generateLogId,
  getPendingLogs,
  removePendingLog,
  syncPendingLogs,
} from '@/features/water-log';
import { ApiError, FakeAccountApiClient, buildFakePet } from '@/shared/api';
import type { WaterLogCreateRequest } from '@/shared/api/types';
import { offlineStorage } from '@/shared/lib/offlineStorage';

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeLogRequest(overrides: Partial<WaterLogCreateRequest> = {}): WaterLogCreateRequest {
  return {
    id: generateLogId(),
    logged_at: new Date().toISOString(),
    volume_ml: 250,
    container: 'cup',
    drink: 'water',
    source: 'tap',
    ...overrides,
  };
}

describe('offlineQueue (MMKV + UUID)', () => {
  beforeEach(() => {
    clearPendingLogs();
    offlineStorage.clearAll();
  });

  it('generates valid unique RFC 4122 UUID v4 identifiers', () => {
    const first = generateLogId();
    const second = generateLogId();

    expect(first).toMatch(UUID_V4_PATTERN);
    expect(second).toMatch(UUID_V4_PATTERN);
    expect(first).not.toBe(second);
  });

  it('enqueues, deduplicates by id, and removes logs in MMKV', () => {
    const first = makeLogRequest({ id: '6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f' });
    const second = makeLogRequest({
      id: '7a2d9c0f-3e4b-4c6d-8f9a-2b3c4d5e6f7a',
      volume_ml: 500,
      container: 'bottle',
    });

    enqueuePendingLog(first);
    enqueuePendingLog(first); // duplicate id ignored
    enqueuePendingLog(second);

    expect(getPendingLogs()).toHaveLength(2);
    expect(getPendingLogs().map((item) => item.id)).toEqual([first.id, second.id]);

    removePendingLog(first.id);
    expect(getPendingLogs().map((item) => item.id)).toEqual([second.id]);
  });

  it('syncs queued items FIFO when online and clears MMKV', async () => {
    const apiClient = new FakeAccountApiClient({
      initialPet: buildFakePet({ today: { total_ml: 0, logs: 0 } as never }),
    });
    const first = makeLogRequest({ volume_ml: 250 });
    const second = makeLogRequest({ volume_ml: 500, container: 'bottle' });

    enqueuePendingLog(first);
    enqueuePendingLog(second);

    const result = await syncPendingLogs(apiClient);

    expect(result.syncedCount).toBe(2);
    expect(result.droppedCount).toBe(0);
    expect(result.remainingCount).toBe(0);
    expect(result.hadNetworkError).toBe(false);
    expect(result.latestResponse?.pet.today.total_ml).toBe(750);
    expect(getPendingLogs()).toEqual([]);
  });

  it('retains queued logs when NETWORK_ERROR occurs', async () => {
    const apiClient = new FakeAccountApiClient({
      simulatedError: new ApiError(0, 'NETWORK_ERROR', 'Offline'),
    });
    const first = makeLogRequest({ volume_ml: 250 });
    const second = makeLogRequest({ volume_ml: 500, container: 'bottle' });

    enqueuePendingLog(first);
    enqueuePendingLog(second);

    const result = await syncPendingLogs(apiClient);

    expect(result.syncedCount).toBe(0);
    expect(result.remainingCount).toBe(2);
    expect(result.hadNetworkError).toBe(true);
    expect(getPendingLogs()).toHaveLength(2);
  });

  it('drops permanent 4xx rejections (FUTURE_DATE / RETRO_LIMIT) while syncing valid items', async () => {
    const futureLog = makeLogRequest({ id: 'future-1' });
    const retroLog = makeLogRequest({ id: 'retro-1' });
    const validLog = makeLogRequest({ id: 'valid-1', volume_ml: 300 });

    enqueuePendingLog(futureLog);
    enqueuePendingLog(retroLog);
    enqueuePendingLog(validLog);

    const fakeBase = new FakeAccountApiClient();
    const client = {
      createWaterLog: jest.fn(async (req: WaterLogCreateRequest) => {
        if (req.id === 'future-1') {
          throw new ApiError(422, 'FUTURE_DATE', 'Future date not allowed');
        }
        if (req.id === 'retro-1') {
          throw new ApiError(422, 'RETRO_LIMIT', 'Older than yesterday');
        }
        return fakeBase.createWaterLog(req);
      }),
    };

    const result = await syncPendingLogs(client);

    expect(result.syncedCount).toBe(1);
    expect(result.droppedCount).toBe(2);
    expect(result.remainingCount).toBe(0);
    expect(getPendingLogs()).toEqual([]);
  });

  it('coalesces concurrent syncPendingLogs calls under a single-flight lock', async () => {
    const first = makeLogRequest({ id: 'sf-1', volume_ml: 250 });
    const second = makeLogRequest({ id: 'sf-2', volume_ml: 500, container: 'bottle' });
    enqueuePendingLog(first);
    enqueuePendingLog(second);

    const fakeBase = new FakeAccountApiClient();
    const createWaterLog = jest.fn(async (req: WaterLogCreateRequest) => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return fakeBase.createWaterLog(req);
    });

    const [resultA, resultB] = await Promise.all([
      syncPendingLogs({ createWaterLog }),
      syncPendingLogs({ createWaterLog }),
    ]);

    expect(createWaterLog).toHaveBeenCalledTimes(2);
    expect(resultA).toEqual(resultB);
    expect(resultA.syncedCount).toBe(2);
    expect(resultA.remainingCount).toBe(0);
    expect(getPendingLogs()).toEqual([]);
  });
});
