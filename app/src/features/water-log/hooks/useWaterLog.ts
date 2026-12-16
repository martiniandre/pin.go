import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { isNetworkError } from '@/shared/api/client';
import { SHARED_QUERY_KEYS } from '@/shared/api/queryKeys';
import type {
  ContainerKind,
  ContainerPresetsResponse,
  ContainerPresetsUpdateRequest,
  DrinkKind,
  GoalResponse,
  GoalUpdateRequest,
  LogSource,
  PetResponse,
  PetUpdateRequest,
  WaterLogCreateRequest,
  WaterLogCreateResponse,
} from '@/shared/api/types';
import {
  getCachedContainers,
  getCachedGoal,
  getCachedPet,
  setCachedContainers,
  setCachedGoal,
  setCachedPet,
} from '@/shared/lib/sessionCache';
import { useAuth } from '@/shared/providers/AuthProvider';

import {
  enqueuePendingLog,
  generateLogId,
  getPendingLogs,
  removePendingLog,
  syncPendingLogs,
  type SyncPendingLogsResult,
} from '../lib/offlineQueue';

export const waterLogQueryKeys = {
  pet: SHARED_QUERY_KEYS.pet,
  goal: SHARED_QUERY_KEYS.goal,
  containers: SHARED_QUERY_KEYS.containers,
  history: SHARED_QUERY_KEYS.historyRoot,
  pendingCount: ['water-log', 'pending-count'] as const,
};

export interface LogWaterInput {
  id?: string;
  logged_at?: string;
  volume_ml: number;
  container: ContainerKind;
  drink: DrinkKind;
  source?: LogSource;
  isToday?: boolean;
}

export interface CreateWaterLogResult {
  offlineQueued: boolean;
  request: WaterLogCreateRequest;
  pet: PetResponse | null;
  serverResponse: WaterLogCreateResponse | null;
  previousPet: PetResponse | null;
}

export interface DeleteWaterLogInput {
  id: string;
  volume_ml: number;
  isToday?: boolean;
  previousPet?: PetResponse | null;
}

export interface DeleteWaterLogResult {
  deletedOffline: boolean;
  pet: PetResponse | null;
}

export function usePetQuery(options: { enabled?: boolean } = {}) {
  const { apiClient, status } = useAuth();
  const isReady = status === 'authenticated' && (options.enabled ?? true);

  return useQuery<PetResponse>({
    queryKey: waterLogQueryKeys.pet,
    queryFn: async () => {
      const pet = await apiClient.getPet();
      setCachedPet(pet);
      return pet;
    },
    initialData: () => (isReady ? (getCachedPet() ?? undefined) : undefined),
    initialDataUpdatedAt: 0,
    enabled: isReady,
  });
}

export function useGoalQuery(options: { enabled?: boolean } = {}) {
  const { apiClient, status } = useAuth();
  const isReady = status === 'authenticated' && (options.enabled ?? true);

  return useQuery<GoalResponse>({
    queryKey: waterLogQueryKeys.goal,
    queryFn: async () => {
      const goal = await apiClient.getGoal();
      setCachedGoal(goal);
      return goal;
    },
    initialData: () => (isReady ? (getCachedGoal() ?? undefined) : undefined),
    initialDataUpdatedAt: 0,
    enabled: isReady,
  });
}

export function useContainersQuery(options: { enabled?: boolean } = {}) {
  const { apiClient, status } = useAuth();
  const isReady = status === 'authenticated' && (options.enabled ?? true);

  return useQuery<ContainerPresetsResponse>({
    queryKey: waterLogQueryKeys.containers,
    queryFn: async () => {
      const containers = await apiClient.getContainers();
      setCachedContainers(containers);
      return containers;
    },
    initialData: () => (isReady ? (getCachedContainers() ?? undefined) : undefined),
    initialDataUpdatedAt: 0,
    enabled: isReady,
  });
}

export function usePendingLogsCount() {
  return useQuery<number>({
    queryKey: waterLogQueryKeys.pendingCount,
    queryFn: () => getPendingLogs().length,
    initialData: () => getPendingLogs().length,
  });
}

export function useUpdatePetMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<PetResponse, Error, PetUpdateRequest>({
    mutationFn: (request) => apiClient.updatePet(request),
    onSuccess: (updatedPet) => {
      queryClient.setQueryData(waterLogQueryKeys.pet, updatedPet);
    },
  });
}

export function useUpdateGoalMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<GoalResponse, Error, GoalUpdateRequest>({
    mutationFn: (request) => apiClient.updateGoal(request),
    onSuccess: (updatedGoal) => {
      queryClient.setQueryData(waterLogQueryKeys.goal, updatedGoal);
      queryClient.setQueryData<PetResponse>(waterLogQueryKeys.pet, (prev) =>
        prev
          ? {
              ...prev,
              today: {
                ...prev.today,
                goal_ml: updatedGoal.goal_ml,
                safety_cap_ml: updatedGoal.safety_cap_ml,
              },
            }
          : prev,
      );
    },
  });
}

export function useUpdateContainersMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<ContainerPresetsResponse, Error, ContainerPresetsUpdateRequest>({
    mutationFn: (request) => apiClient.updateContainers(request),
    onSuccess: (updated) => {
      queryClient.setQueryData(waterLogQueryKeys.containers, updated);
    },
  });
}

interface InternalCreateVariables {
  request: WaterLogCreateRequest;
  isToday: boolean;
}

interface CreateContext {
  previousPet: PetResponse | null;
}

/**
 * Logs water with immediate (<100ms) optimistic cache update and automatic MMKV queueing when offline.
 */
export function useCreateWaterLogMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  const previousPetByRequestIdRef = useRef(new Map<string, PetResponse | null>());
  const inFlightCreatesRef = useRef(0);
  const { data: pendingCount = 0 } = usePendingLogsCount();

  const refreshPendingCount = useCallback(() => {
    const count = getPendingLogs().length;
    queryClient.setQueryData(waterLogQueryKeys.pendingCount, count);
    return count;
  }, [queryClient]);

  const mutation = useMutation<CreateWaterLogResult, Error, InternalCreateVariables, CreateContext>(
    {
      onMutate: async ({ request, isToday }) => {
        inFlightCreatesRef.current += 1;
        await queryClient.cancelQueries({ queryKey: waterLogQueryKeys.pet });
        const previousPet = queryClient.getQueryData<PetResponse>(waterLogQueryKeys.pet) ?? null;
        previousPetByRequestIdRef.current.set(request.id, previousPet);

        if (previousPet && isToday) {
          const nextTotalMl = previousPet.today.total_ml + request.volume_ml;
          const optimisticPet: PetResponse = {
            ...previousPet,
            today: {
              ...previousPet.today,
              total_ml: nextTotalMl,
              logs: previousPet.today.logs + 1,
              last_log_at: request.logged_at,
              safety_cap_reached: nextTotalMl > previousPet.today.safety_cap_ml,
            },
          };
          queryClient.setQueryData(waterLogQueryKeys.pet, optimisticPet);
          setCachedPet(optimisticPet);
        }

        return { previousPet };
      },
      mutationFn: async ({ request, isToday }) => {
        const previousPet = previousPetByRequestIdRef.current.get(request.id) ?? null;
        try {
          const serverResponse = await apiClient.createWaterLog(request);
          return {
            offlineQueued: false,
            request,
            pet: serverResponse.pet,
            serverResponse,
            previousPet: isToday ? previousPet : null,
          };
        } catch (error) {
          if (isNetworkError(error)) {
            const nextQueue = enqueuePendingLog(request);
            queryClient.setQueryData(waterLogQueryKeys.pendingCount, nextQueue.length);
            const currentPet =
              queryClient.getQueryData<PetResponse>(waterLogQueryKeys.pet) ?? null;
            return {
              offlineQueued: true,
              request,
              pet: currentPet,
              serverResponse: null,
              previousPet: isToday ? previousPet : null,
            };
          }
          throw error;
        } finally {
          previousPetByRequestIdRef.current.delete(request.id);
        }
      },
      onSuccess: (result) => {
        inFlightCreatesRef.current = Math.max(0, inFlightCreatesRef.current - 1);
        if (!result.offlineQueued && result.serverResponse) {
          setCachedPet(result.serverResponse.pet);
          removePendingLog(result.request.id);
          if (inFlightCreatesRef.current === 0) {
            queryClient.setQueryData(waterLogQueryKeys.pet, result.serverResponse.pet);
          } else {
            void queryClient.invalidateQueries({ queryKey: waterLogQueryKeys.pet });
          }
          refreshPendingCount();
          void queryClient.invalidateQueries({ queryKey: waterLogQueryKeys.history });
        }
      },
      onError: (_error, variables, context) => {
        inFlightCreatesRef.current = Math.max(0, inFlightCreatesRef.current - 1);
        previousPetByRequestIdRef.current.delete(variables.request.id);
        if (inFlightCreatesRef.current === 0 && context?.previousPet) {
          queryClient.setQueryData(waterLogQueryKeys.pet, context.previousPet);
        } else {
          void queryClient.invalidateQueries({ queryKey: waterLogQueryKeys.pet });
        }
      },
    },
  );

  const logWater = useCallback(
    async (input: LogWaterInput): Promise<CreateWaterLogResult> => {
      const request: WaterLogCreateRequest = {
        id: input.id ?? generateLogId(),
        logged_at: input.logged_at ?? new Date().toISOString(),
        volume_ml: input.volume_ml,
        container: input.container,
        drink: input.drink,
        source: input.source ?? 'tap',
      };
      return mutation.mutateAsync({
        request,
        isToday: input.isToday ?? true,
      });
    },
    [mutation],
  );

  return {
    ...mutation,
    logWater,
    pendingCount,
    refreshPendingCount,
  };
}

/**
 * Deletes a water log (or removes an unsynced item from MMKV queue) and reconciles the pet cache.
 */
export function useDeleteWaterLogMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<DeleteWaterLogResult, Error, DeleteWaterLogInput, CreateContext>({
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: waterLogQueryKeys.pet });
      const previousPet =
        input.previousPet ?? queryClient.getQueryData<PetResponse>(waterLogQueryKeys.pet) ?? null;

      const current = queryClient.getQueryData<PetResponse>(waterLogQueryKeys.pet);
      if (current && input.isToday !== false) {
        const nextTotalMl = Math.max(0, current.today.total_ml - input.volume_ml);
        const nextLogs = Math.max(0, current.today.logs - 1);
        queryClient.setQueryData<PetResponse>(waterLogQueryKeys.pet, {
          ...current,
          today: {
            ...current.today,
            total_ml: nextTotalMl,
            logs: nextLogs,
            safety_cap_reached: nextTotalMl > current.today.safety_cap_ml,
          },
        });
      }

      return { previousPet };
    },
    mutationFn: async (input) => {
      const isPendingOffline = getPendingLogs().some((item) => item.id === input.id);
      if (isPendingOffline) {
        const remaining = removePendingLog(input.id);
        queryClient.setQueryData(waterLogQueryKeys.pendingCount, remaining.length);
        if (input.previousPet) {
          queryClient.setQueryData(waterLogQueryKeys.pet, input.previousPet);
        }
        return {
          deletedOffline: true,
          pet: queryClient.getQueryData<PetResponse>(waterLogQueryKeys.pet) ?? null,
        };
      }

      const response = await apiClient.deleteWaterLog(input.id);
      return {
        deletedOffline: false,
        pet: response.pet,
      };
    },
    onSuccess: (result) => {
      if (!result.deletedOffline && result.pet) {
        queryClient.setQueryData(waterLogQueryKeys.pet, result.pet);
        void queryClient.invalidateQueries({ queryKey: waterLogQueryKeys.history });
      }
    },
    onError: (_error, _variables, context) => {
      if (context?.previousPet) {
        queryClient.setQueryData(waterLogQueryKeys.pet, context.previousPet);
      }
    },
  });
}

/**
 * Syncs queued MMKV water logs with the server and updates cached pet state.
 */
export function useSyncPendingLogs() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  const [isSyncing, setIsSyncing] = useState(false);

  const flushQueue = useCallback(async (): Promise<SyncPendingLogsResult> => {
    const result = await syncPendingLogs(apiClient);
    queryClient.setQueryData(waterLogQueryKeys.pendingCount, result.remainingCount);
    if (result.latestResponse) {
      queryClient.setQueryData(waterLogQueryKeys.pet, result.latestResponse.pet);
    }
    if (result.syncedCount > 0) {
      void queryClient.invalidateQueries({ queryKey: waterLogQueryKeys.history });
    }
    return result;
  }, [apiClient, queryClient]);

  const syncNow = useCallback(async (): Promise<SyncPendingLogsResult> => {
    setIsSyncing(true);
    try {
      return await flushQueue();
    } finally {
      setIsSyncing(false);
    }
  }, [flushQueue]);

  return {
    isSyncing,
    flushQueue,
    syncNow,
  };
}
