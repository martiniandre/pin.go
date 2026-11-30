import { Linking, Platform } from 'react-native';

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
 * Safe default notification permission adapter that opens OS settings without requiring
 * native modules unavailable in Expo Go or Jest.
 */
export const defaultNotificationPort: NotificationPermissionPort = {
  async getStatus() {
    return 'undetermined';
  },
  async requestPermission() {
    return { status: 'denied', pushToken: null };
  },
  async openSystemSettings() {
    await Linking.openSettings();
  },
};

export function resolvePushPlatform(): PushPlatform {
  if (Platform.OS === 'ios') {
    return 'ios';
  }
  if (Platform.OS === 'android') {
    return 'android';
  }
  return 'web';
}
