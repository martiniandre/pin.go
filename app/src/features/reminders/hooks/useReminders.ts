import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { SHARED_QUERY_KEYS } from '@/shared/api/queryKeys';
import type {
  PushTokenRegisterRequest,
  PushTokenResponse,
  ReminderSettingsResponse,
  ReminderSettingsUpdateRequest,
} from '@/shared/api/types';
import { useAuth } from '@/shared/providers/AuthProvider';

export function useRemindersQuery(options: { enabled?: boolean } = {}) {
  const { apiClient, status } = useAuth();
  const isReady = status === 'authenticated' && (options.enabled ?? true);

  return useQuery<ReminderSettingsResponse>({
    queryKey: SHARED_QUERY_KEYS.reminders,
    queryFn: () => apiClient.getReminders(),
    enabled: isReady,
  });
}

export function useUpdateRemindersMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<ReminderSettingsResponse, Error, ReminderSettingsUpdateRequest>({
    mutationFn: (payload) => apiClient.updateReminders(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(SHARED_QUERY_KEYS.reminders, updated);
    },
  });
}

export function useRegisterPushTokenMutation() {
  const { apiClient } = useAuth();

  return useMutation<PushTokenResponse, Error, PushTokenRegisterRequest>({
    mutationFn: (payload) => apiClient.registerPushToken(payload),
  });
}
