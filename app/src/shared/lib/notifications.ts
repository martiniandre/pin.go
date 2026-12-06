import Constants from 'expo-constants';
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

interface ExpoNotificationsLike {
  getPermissionsAsync: () => Promise<{ status: string }>;
  requestPermissionsAsync: () => Promise<{ status: string }>;
  getExpoPushTokenAsync: (options?: { projectId?: string }) => Promise<{ data: string }>;
  setNotificationChannelAsync?: (
    channelId: string,
    channel: { name: string; importance: number },
  ) => Promise<unknown>;
  setNotificationHandler?: (handler: {
    handleNotification: () => Promise<{
      shouldShowBanner: boolean;
      shouldShowList: boolean;
      shouldPlaySound: boolean;
      shouldSetBadge: boolean;
    }>;
  }) => void;
  AndroidImportance?: { DEFAULT?: number };
}

function normalizeStatus(raw: string): NotificationPermissionStatus {
  if (raw === 'granted') {
    return 'granted';
  }
  if (raw === 'denied') {
    return 'denied';
  }
  return 'undetermined';
}

function getExpoProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/**
 * Creates a NotificationPermissionPort backed by expo-notifications when running in a
 * native development/production build, falling back safely on Web or Jest.
 */
export function createNotificationPort(
  loadModule?: () => ExpoNotificationsLike | null,
): NotificationPermissionPort {
  const resolveModule = (): ExpoNotificationsLike | null => {
    if (loadModule) {
      return loadModule();
    }
    if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
      return null;
    }
    try {
      // Dynamic require keeps Jest and Expo Go working even before native prebuild.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('expo-notifications') as ExpoNotificationsLike;
    } catch {
      return null;
    }
  };

  return {
    async getStatus() {
      const mod = resolveModule();
      if (!mod) {
        return 'undetermined';
      }
      try {
        const res = await mod.getPermissionsAsync();
        return normalizeStatus(res.status);
      } catch {
        return 'undetermined';
      }
    },
    async requestPermission() {
      const mod = resolveModule();
      if (!mod) {
        return { status: 'denied', pushToken: null };
      }
      try {
        const res = await mod.requestPermissionsAsync();
        if (res.status !== 'granted') {
          return { status: 'denied', pushToken: null };
        }
        if (Platform.OS === 'android' && mod.setNotificationChannelAsync) {
          await mod
            .setNotificationChannelAsync('hydration-reminders', {
              name: 'Lembretes de água',
              importance: mod.AndroidImportance?.DEFAULT ?? 3,
            })
            .catch(() => undefined);
        }
        mod.setNotificationHandler?.({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: false,
          }),
        });
        try {
          const projectId = getExpoProjectId();
          const tokenRes = await mod.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
          return { status: 'granted', pushToken: tokenRes.data || null };
        } catch {
          return { status: 'granted', pushToken: null };
        }
      } catch {
        return { status: 'denied', pushToken: null };
      }
    },
    async openSystemSettings() {
      await Linking.openSettings();
    },
  };
}

export const defaultNotificationPort: NotificationPermissionPort = createNotificationPort();

export function resolvePushPlatform(): PushPlatform {
  if (Platform.OS === 'ios') {
    return 'ios';
  }
  if (Platform.OS === 'android') {
    return 'android';
  }
  return 'web';
}
