import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { SHARED_QUERY_KEYS } from '@/shared/api/queryKeys';
import type {
  PushTokenRegisterRequest,
  PushTokenResponse,
  ReminderSettingsResponse,
  ReminderSettingsUpdateRequest,
} from '@/shared/api/types';
import { normalizeLanguage } from '@/shared/i18n';
import { useAuth } from '@/shared/providers/AuthProvider';

import { syncLocalReminders } from '../lib/localReminders';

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

/**
 * Keeps local device notifications in sync with reminder settings, pet state, and app language (RF-35, RF-36).
 */
export function useLocalRemindersSync() {
  const { i18n } = useTranslation();
  const remindersQuery = useRemindersQuery();
  const petQuery = usePetQuery();

  useEffect(() => {
    if (!remindersQuery.data || !petQuery.data) {
      return;
    }
    void syncLocalReminders({
      settings: remindersQuery.data,
      petName: petQuery.data.name,
      petState: petQuery.data.state,
      language: normalizeLanguage(i18n.language),
    });
  }, [i18n.language, petQuery.data, remindersQuery.data]);
}
