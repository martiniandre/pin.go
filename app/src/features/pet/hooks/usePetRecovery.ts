import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { SHARED_QUERY_KEYS } from '@/shared/api/queryKeys';
import type {
  ContainerPresetItem,
  ContainerPresetsResponse,
  PetEvent,
  PetResponse,
} from '@/shared/api/types';
import { generateUuid } from '@/shared/lib/uuid';
import { useAuth } from '@/shared/providers/AuthProvider';

const FALLBACK_DEFAULT_CONTAINER: ContainerPresetItem = {
  kind: 'cup',
  volume_ml: 250,
  is_default: true,
};

export function usePetProfileQuery() {
  const { apiClient, status } = useAuth();

  return useQuery<PetResponse>({
    queryKey: SHARED_QUERY_KEYS.pet,
    queryFn: () => apiClient.getPet(),
    enabled: status === 'authenticated',
  });
}

export function usePetContainersQuery() {
  const { apiClient, status } = useAuth();

  return useQuery<ContainerPresetsResponse>({
    queryKey: SHARED_QUERY_KEYS.containers,
    queryFn: () => apiClient.getContainers(),
    enabled: status === 'authenticated',
  });
}

export function resolveDefaultContainer(
  presets?: ContainerPresetItem[] | null,
): ContainerPresetItem {
  if (!presets || presets.length === 0) {
    return FALLBACK_DEFAULT_CONTAINER;
  }
  return (
    presets.find((item) => item.is_default) ??
    presets.find((item) => item.kind === 'cup') ??
    presets[0] ??
    FALLBACK_DEFAULT_CONTAINER
  );
}

export function useAckPetEventsMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<PetResponse, Error, PetEvent[]>({
    mutationFn: (events) => apiClient.ackPetEvents({ events }),
    onSuccess: (updatedPet) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.pet, updatedPet);
    },
  });
}

export interface RecoveryLogOptions {
  defaultContainer: ContainerPresetItem;
  ackBeforeLog?: boolean;
  ackAfterIfPresent?: boolean;
  setWakeUpNotice?: boolean;
}

export function useRecoveryLogCupMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<PetResponse, Error, RecoveryLogOptions>({
    mutationFn: async ({
      defaultContainer,
      ackBeforeLog = false,
      ackAfterIfPresent = false,
      setWakeUpNotice = false,
    }) => {
      if (ackBeforeLog) {
        await apiClient.ackPetEvents({ events: ['life_lost'] });
      }

      const logResult = await apiClient.createWaterLog({
        id: generateUuid(),
        logged_at: new Date().toISOString(),
        volume_ml: defaultContainer.volume_ml,
        container: defaultContainer.kind,
        drink: 'water',
        source: 'tap',
      });

      let finalPet = logResult.pet;
      if (ackAfterIfPresent && finalPet.pending_events.includes('life_lost')) {
        finalPet = await apiClient.ackPetEvents({ events: ['life_lost'] });
      }

      if (setWakeUpNotice) {
        queryClient.setQueryData(SHARED_QUERY_KEYS.wakeUpNotice, true);
      }

      return finalPet;
    },
    onSuccess: (updatedPet) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.pet, updatedPet);
      void queryClient.invalidateQueries({ queryKey: SHARED_QUERY_KEYS.historyRoot });
    },
  });
}
