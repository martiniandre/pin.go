import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { enqueuePendingLog } from '@/features/water-log/lib/offlineQueue';
import { isNetworkError } from '@/shared/api/client';
import { SHARED_QUERY_KEYS } from '@/shared/api/queryKeys';
import type {
  HistoryResponse,
  PetResponse,
  WaterLogCreateRequest,
  WaterLogItem,
} from '@/shared/api/types';
import { generateUuid } from '@/shared/lib/uuid';
import { useAuth } from '@/shared/providers/AuthProvider';

export function useHistoryQuery(days = 7, options: { enabled?: boolean } = {}) {
  const { apiClient, status } = useAuth();
  const isReady = status === 'authenticated' && (options.enabled ?? true);

  return useQuery<HistoryResponse>({
    queryKey: SHARED_QUERY_KEYS.history(days),
    queryFn: () => apiClient.getHistory(days),
    enabled: isReady,
  });
}

export { usePetQuery as useHistoryPetQuery };

interface DeleteHistoryVariables {
  log: WaterLogItem;
}

interface DeleteHistoryContext {
  previousHistory: HistoryResponse | undefined;
  previousPet: PetResponse | undefined;
}

function applyOptimisticDeleteToHistory(
  current: HistoryResponse | undefined,
  log: WaterLogItem,
): HistoryResponse | undefined {
  if (!current) {
    return current;
  }

  const nextTodayLogs = current.today_logs.filter((item) => item.id !== log.id);
  const nextItems = current.items.map((item) => {
    if (!item.is_today) {
      return item;
    }
    const nextTotalMl = Math.max(0, item.total_ml - log.volume_ml);
    const nextLogsCount = Math.max(0, item.logs_count - 1);
    return {
      ...item,
      total_ml: nextTotalMl,
      logs_count: nextLogsCount,
      has_log: nextLogsCount > 0,
      goal_met: nextTotalMl >= item.goal_ml,
    };
  });

  return {
    ...current,
    logged_days_count: nextItems.filter((item) => item.has_log).length,
    items: nextItems,
    today_logs: nextTodayLogs,
  };
}

function applyOptimisticRestoreToHistory(
  current: HistoryResponse | undefined,
  restoredLog: WaterLogItem,
): HistoryResponse | undefined {
  if (!current) {
    return current;
  }

  const nextTodayLogs = [restoredLog, ...current.today_logs].sort(
    (a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime(),
  );
  const nextItems = current.items.map((item) => {
    if (!item.is_today) {
      return item;
    }
    const nextTotalMl = item.total_ml + restoredLog.volume_ml;
    const nextLogsCount = item.logs_count + 1;
    return {
      ...item,
      total_ml: nextTotalMl,
      logs_count: nextLogsCount,
      has_log: true,
      goal_met: nextTotalMl >= item.goal_ml,
    };
  });

  return {
    ...current,
    logged_days_count: nextItems.filter((item) => item.has_log).length,
    items: nextItems,
    today_logs: nextTodayLogs,
  };
}

/**
 * Deletes one of today's logs with optimistic history and pet updates (RF-22).
 */
export function useDeleteHistoryLogMutation(days = 7) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<PetResponse, Error, DeleteHistoryVariables, DeleteHistoryContext>({
    onMutate: async ({ log }) => {
      const historyKey = SHARED_QUERY_KEYS.history(days);
      await queryClient.cancelQueries({ queryKey: historyKey });
      await queryClient.cancelQueries({ queryKey: SHARED_QUERY_KEYS.pet });

      const previousHistory = queryClient.getQueryData<HistoryResponse>(historyKey);
      const previousPet = queryClient.getQueryData<PetResponse>(SHARED_QUERY_KEYS.pet);

      queryClient.setQueryData<HistoryResponse | undefined>(historyKey, (current) =>
        applyOptimisticDeleteToHistory(current, log),
      );

      if (previousPet) {
        const nextTotalMl = Math.max(0, previousPet.today.total_ml - log.volume_ml);
        const nextLogs = Math.max(0, previousPet.today.logs - 1);
        queryClient.setQueryData<PetResponse>(SHARED_QUERY_KEYS.pet, {
          ...previousPet,
          today: {
            ...previousPet.today,
            total_ml: nextTotalMl,
            logs: nextLogs,
            safety_cap_reached: nextTotalMl > previousPet.today.safety_cap_ml,
          },
        });
      }

      return { previousHistory, previousPet };
    },
    mutationFn: async ({ log }) => {
      const response = await apiClient.deleteWaterLog(log.id);
      return response.pet;
    },
    onSuccess: (updatedPet) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.pet, updatedPet);
      void queryClient.invalidateQueries({ queryKey: SHARED_QUERY_KEYS.historyRoot });
    },
    onError: (_error, _variables, context) => {
      const historyKey = SHARED_QUERY_KEYS.history(days);
      if (context?.previousHistory) {
        queryClient.setQueryData(historyKey, context.previousHistory);
      }
      if (context?.previousPet) {
        queryClient.setQueryData(SHARED_QUERY_KEYS.pet, context.previousPet);
      }
    },
  });
}

interface UndoHistoryVariables {
  deletedLog: WaterLogItem;
  restoredId: string;
}

interface UndoHistoryResult {
  queuedOffline: boolean;
  pet: PetResponse | null;
}

/**
 * Recreates a recently deleted log using a new device UUID (RF-22, RF-24).
 */
export function useUndoDeleteHistoryLogMutation(days = 7) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  const mutation = useMutation<UndoHistoryResult, Error, UndoHistoryVariables, DeleteHistoryContext>({
    onMutate: async ({ deletedLog, restoredId }) => {
      const historyKey = SHARED_QUERY_KEYS.history(days);
      await queryClient.cancelQueries({ queryKey: historyKey });
      await queryClient.cancelQueries({ queryKey: SHARED_QUERY_KEYS.pet });

      const previousHistory = queryClient.getQueryData<HistoryResponse>(historyKey);
      const previousPet = queryClient.getQueryData<PetResponse>(SHARED_QUERY_KEYS.pet);

      const optimisticLog: WaterLogItem = {
        ...deletedLog,
        id: restoredId,
      };

      queryClient.setQueryData<HistoryResponse | undefined>(historyKey, (current) =>
        applyOptimisticRestoreToHistory(current, optimisticLog),
      );

      if (previousPet) {
        const nextTotalMl = previousPet.today.total_ml + deletedLog.volume_ml;
        queryClient.setQueryData<PetResponse>(SHARED_QUERY_KEYS.pet, {
          ...previousPet,
          today: {
            ...previousPet.today,
            total_ml: nextTotalMl,
            logs: previousPet.today.logs + 1,
            safety_cap_reached: nextTotalMl > previousPet.today.safety_cap_ml,
          },
        });
      }

      return { previousHistory, previousPet };
    },
    mutationFn: async ({ deletedLog, restoredId }) => {
      const request: WaterLogCreateRequest = {
        id: restoredId,
        logged_at: deletedLog.logged_at,
        volume_ml: deletedLog.volume_ml,
        container: deletedLog.container,
        drink: deletedLog.drink,
        source: deletedLog.source,
      };

      try {
        const created = await apiClient.createWaterLog(request);
        return {
          queuedOffline: false,
          pet: created.pet,
        };
      } catch (error) {
        if (isNetworkError(error)) {
          enqueuePendingLog(request);
          return {
            queuedOffline: true,
            pet: queryClient.getQueryData<PetResponse>(SHARED_QUERY_KEYS.pet) ?? null,
          };
        }
        throw error;
      }
    },
    onSuccess: (result) => {
      if (!result.queuedOffline && result.pet) {
        queryClient.setQueryData(SHARED_QUERY_KEYS.pet, result.pet);
        void queryClient.invalidateQueries({ queryKey: SHARED_QUERY_KEYS.historyRoot });
      }
    },
    onError: (_error, _variables, context) => {
      const historyKey = SHARED_QUERY_KEYS.history(days);
      if (context?.previousHistory) {
        queryClient.setQueryData(historyKey, context.previousHistory);
      }
      if (context?.previousPet) {
        queryClient.setQueryData(SHARED_QUERY_KEYS.pet, context.previousPet);
      }
    },
  });

  const restoreLog = useCallback(
    (deletedLog: WaterLogItem) =>
      mutation.mutateAsync({
        deletedLog,
        restoredId: generateUuid(),
      }),
    [mutation],
  );

  return {
    ...mutation,
    restoreLog,
  };
}
