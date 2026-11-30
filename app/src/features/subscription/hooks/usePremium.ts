import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/shared/api/client';
import { SHARED_QUERY_KEYS } from '@/shared/api/queryKeys';
import type {
  AccountProfileResponse,
  CheckoutRequest,
  CityUpdateRequest,
  DashboardResponse,
  PausePetRequest,
  PetCosmeticsUpdateRequest,
  PetResponse,
  RestoreSubscriptionRequest,
  SubscriptionResponse,
} from '@/shared/api/types';
import { useAuth } from '@/shared/providers/AuthProvider';

export function useSubscriptionQuery(options: { enabled?: boolean } = {}) {
  const { apiClient, status } = useAuth();
  return useQuery<SubscriptionResponse>({
    queryKey: SHARED_QUERY_KEYS.subscription,
    queryFn: () => apiClient.getSubscription(),
    enabled: status === 'authenticated' && (options.enabled ?? true),
  });
}

export function useCheckoutMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation<SubscriptionResponse, Error, CheckoutRequest>({
    mutationFn: (payload) => apiClient.checkoutSubscription(payload),
    onSuccess: (sub) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.subscription, sub);
    },
  });
}

export function useRestoreSubscriptionMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation<SubscriptionResponse, Error, RestoreSubscriptionRequest>({
    mutationFn: (payload) => apiClient.restoreSubscription(payload),
    onSuccess: (sub) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.subscription, sub);
    },
  });
}

export function usePausePetMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation<PetResponse, Error, PausePetRequest>({
    mutationFn: (payload) => apiClient.pausePet(payload),
    onSuccess: (pet) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.pet, pet);
    },
  });
}

export function useUnpausePetMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation<PetResponse, Error, void>({
    mutationFn: () => apiClient.unpausePet(),
    onSuccess: (pet) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.pet, pet);
    },
  });
}

export function useUpdatePetCosmeticsMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation<PetResponse, Error, PetCosmeticsUpdateRequest>({
    mutationFn: (payload) => apiClient.updatePetCosmetics(payload),
    onSuccess: (pet) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.pet, pet);
    },
  });
}

export function useUpdateCityMutation() {
  const { apiClient } = useAuth();
  return useMutation<AccountProfileResponse, Error, CityUpdateRequest>({
    mutationFn: (payload) => apiClient.updateCity(payload),
  });
}

export function useDashboardQuery(month?: string, options: { enabled?: boolean } = {}) {
  const { apiClient, status } = useAuth();
  return useQuery<DashboardResponse>({
    queryKey: SHARED_QUERY_KEYS.dashboard(month),
    queryFn: () => apiClient.getDashboard(month),
    enabled: status === 'authenticated' && (options.enabled ?? true),
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status < 500) {
        return false;
      }
      return failureCount < 1;
    },
  });
}
