import type { PushPlatform } from '@/shared/api/types';

export type NotificationPermissionStatus = 'granted' | 'denied' | 'undetermined';

export interface NotificationPermissionResult {
  status: 'granted' | 'denied';
  pushToken: string | null;
}

export interface NotificationPermissionPort {
  getStatus(): Promise<NotificationPermissionStatus>;
  requestPermission(): Promise<NotificationPermissionResult>;
  openSystemSettings(): Promise<void>;
}

/**
 * Lightweight web notification port keeping expo-notifications and expo-constants out of the web bundle.
 */
export function createNotificationPort(): NotificationPermissionPort {
  return {
    async getStatus() {
      return 'undetermined';
    },
    async requestPermission() {
      return { status: 'denied', pushToken: null };
    },
    async openSystemSettings() {
      // No system notification settings screen on web.
    },
  };
}

export const defaultNotificationPort: NotificationPermissionPort = createNotificationPort();

export function resolvePushPlatform(): PushPlatform {
  return 'web';
}
