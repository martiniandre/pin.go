import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import {
  REMINDER_ACTION_LOG_BOTTLE,
  REMINDER_ACTION_LOG_CUP,
} from '../lib/localReminders';

interface NotificationResponseLike {
  actionIdentifier?: string;
  notification?: {
    request?: {
      identifier?: string;
    };
  };
}

interface ExpoNotificationsResponseModule {
  addNotificationResponseReceivedListener?: (
    listener: (response: NotificationResponseLike) => void,
  ) => { remove: () => void };
  getLastNotificationResponseAsync?: () => Promise<NotificationResponseLike | null>;
}

/**
 * Listens for quick-log action buttons ("+ Copo" / "+ Garrafa") tapped on local reminder notifications
 * and routes directly to /quick-log so the log is recorded in one tap (RF-26, RF-35).
 */
export function useNotificationActionHandler(): void {
  const handledIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
      return;
    }

    let notifications: ExpoNotificationsResponseModule | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      notifications = require('expo-notifications') as ExpoNotificationsResponseModule;
    } catch {
      return;
    }

    const handleResponse = (response: NotificationResponseLike | null) => {
      if (!response?.actionIdentifier) {
        return;
      }
      const reqId = response.notification?.request?.identifier ?? '';
      const dedupeKey = `${reqId}:${response.actionIdentifier}`;
      if (handledIdsRef.current.has(dedupeKey)) {
        return;
      }

      if (response.actionIdentifier === REMINDER_ACTION_LOG_CUP) {
        handledIdsRef.current.add(dedupeKey);
        router.push('/quick-log?container=cup&source=shortcut');
      } else if (response.actionIdentifier === REMINDER_ACTION_LOG_BOTTLE) {
        handledIdsRef.current.add(dedupeKey);
        router.push('/quick-log?container=bottle&source=shortcut');
      }
    };

    const subscription = notifications.addNotificationResponseReceivedListener?.(handleResponse);

    if (notifications.getLastNotificationResponseAsync) {
      void notifications
        .getLastNotificationResponseAsync()
        .then(handleResponse)
        .catch(() => {
          // Ignore if last notification response is unavailable.
        });
    }

    return () => {
      subscription?.remove();
    };
  }, []);
}
