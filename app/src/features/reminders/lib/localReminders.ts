import { Platform } from 'react-native';

import type { PetState, ReminderSettingsResponse } from '@/shared/api/types';
import { isSoundEnabled } from '@/shared/lib/preferences';

export interface ReminderSlot {
  hour: number;
  minute: number;
}

const MAX_DAILY_CAP = 6;
const ANDROID_CHANNEL_ID = 'hydration-reminders';
export const REMINDER_CATEGORY_ID = 'pingo-reminder-actions';
export const REMINDER_ACTION_LOG_CUP = 'log-cup';
export const REMINDER_ACTION_LOG_BOTTLE = 'log-bottle';

function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return hour * 60 + minute;
}

export function isInsideQuietHours(
  minutesOfDay: number,
  quietStart: string,
  quietEnd: string,
): boolean {
  const start = parseTimeToMinutes(quietStart);
  const end = parseTimeToMinutes(quietEnd);
  if (start === null || end === null || start === end) {
    return false;
  }
  if (start < end) {
    return minutesOfDay >= start && minutesOfDay < end;
  }
  // Overnight quiet window (e.g. 22:00 -> 07:00)
  return minutesOfDay >= start || minutesOfDay < end;
}

/**
 * Computes eligible daily reminder slots enforcing quiet hours and the safety cap of 6/day (RF-35, RF-36).
 */
export function computeReminderSlots(settings: ReminderSettingsResponse): ReminderSlot[] {
  if (!settings.enabled) {
    return [];
  }

  const cap = Math.max(0, Math.min(settings.max_per_day, settings.max_allowed_per_day, MAX_DAILY_CAP));
  if (cap === 0) {
    return [];
  }

  const candidateMinutes: number[] = [];

  if (settings.kind === 'fixed') {
    for (const rawTime of settings.times) {
      const mins = parseTimeToMinutes(rawTime);
      if (mins !== null) {
        candidateMinutes.push(mins);
      }
    }
  } else {
    const start = parseTimeToMinutes(settings.interval_start);
    const end = parseTimeToMinutes(settings.interval_end);
    const step = Math.max(30, settings.interval_minutes || 120);
    if (start !== null && end !== null && start <= end) {
      for (let m = start; m <= end; m += step) {
        candidateMinutes.push(m);
        if (candidateMinutes.length >= 24) {
          break;
        }
      }
    }
  }

  const uniqueSorted = Array.from(new Set(candidateMinutes)).sort((a, b) => a - b);
  const eligible = uniqueSorted.filter(
    (mins) => !isInsideQuietHours(mins, settings.quiet_start, settings.quiet_end),
  );

  return eligible.slice(0, cap).map((mins) => ({
    hour: Math.floor(mins / 60),
    minute: mins % 60,
  }));
}

/**
 * Computes an optional gentle "last-call" reminder 45 minutes before quiet hours start,
 * strictly respecting the 6/day safety cap, quiet hours, and never scheduling in early morning (00:00–07:00).
 */
export function computeLastCallSlot(
  settings: ReminderSettingsResponse,
  existingSlots: readonly ReminderSlot[],
): ReminderSlot | null {
  if (!settings.enabled) {
    return null;
  }
  const cap = Math.max(0, Math.min(settings.max_per_day, settings.max_allowed_per_day, MAX_DAILY_CAP));
  if (existingSlots.length >= cap) {
    return null;
  }
  const quietStartMinutes = parseTimeToMinutes(settings.quiet_start);
  if (quietStartMinutes === null) {
    return null;
  }
  const candidateMinutes = quietStartMinutes - 45;
  // Never schedule in early morning (before 07:00) or inside quiet hours.
  if (candidateMinutes < 7 * 60) {
    return null;
  }
  if (isInsideQuietHours(candidateMinutes, settings.quiet_start, settings.quiet_end)) {
    return null;
  }
  // Avoid duplicating if another reminder is already within 30 minutes of last-call.
  const tooClose = existingSlots.some((slot) => {
    const slotMins = slot.hour * 60 + slot.minute;
    return Math.abs(slotMins - candidateMinutes) < 30;
  });
  if (tooClose) {
    return null;
  }
  return {
    hour: Math.floor(candidateMinutes / 60),
    minute: candidateMinutes % 60,
  };
}

interface ExpoNotificationsLike {
  getPermissionsAsync: () => Promise<{ status?: string; granted?: boolean }>;
  cancelAllScheduledNotificationsAsync: () => Promise<void>;
  setNotificationChannelAsync?: (
    channelId: string,
    channel: { name: string; importance: number },
  ) => Promise<unknown>;
  setNotificationCategoryAsync?: (
    identifier: string,
    actions: {
      identifier: string;
      buttonTitle: string;
      options?: { opensAppToForeground?: boolean };
    }[],
  ) => Promise<unknown>;
  scheduleNotificationAsync: (request: {
    content: {
      title: string;
      body: string;
      sound?: boolean;
      categoryIdentifier?: string;
      data?: Record<string, unknown>;
    };
    trigger: { type: string; hour: number; minute: number; channelId?: string };
  }) => Promise<string>;
}

function loadNotifications(): ExpoNotificationsLike | null {
  if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as ExpoNotificationsLike;
  } catch {
    return null;
  }
}

export async function cancelAllLocalReminders(): Promise<void> {
  const notifications = loadNotifications();
  if (!notifications) {
    return;
  }
  try {
    await notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore when notifications are unavailable on device.
  }
}

/**
 * Schedules guilt-free daily local notifications matching the user's reminder settings,
 * pet state (never notifies if fainted or paused), quiet hours, and active language (RF-35, RF-36).
 */
export async function syncLocalReminders(input: {
  settings: ReminderSettingsResponse;
  petName: string;
  petState: PetState;
  language: 'pt-BR' | 'en';
}): Promise<number> {
  const notifications = loadNotifications();
  if (!notifications) {
    return 0;
  }

  try {
    await notifications.cancelAllScheduledNotificationsAsync();

    if (
      !input.settings.enabled ||
      input.petState === 'fainted' ||
      input.petState === 'paused'
    ) {
      return 0;
    }

    const permissions = await notifications.getPermissionsAsync();
    const granted = permissions.granted === true || permissions.status === 'granted';
    if (!granted) {
      return 0;
    }

    if (Platform.OS === 'android' && notifications.setNotificationChannelAsync) {
      await notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: input.language === 'en' ? 'Water reminders' : 'Lembretes de água',
        importance: 3,
      });
    }

    if (notifications.setNotificationCategoryAsync) {
      await notifications.setNotificationCategoryAsync(REMINDER_CATEGORY_ID, [
        {
          identifier: REMINDER_ACTION_LOG_CUP,
          buttonTitle: input.language === 'en' ? '+ Cup' : '+ Copo',
          options: { opensAppToForeground: true },
        },
        {
          identifier: REMINDER_ACTION_LOG_BOTTLE,
          buttonTitle: input.language === 'en' ? '+ Bottle' : '+ Garrafa',
          options: { opensAppToForeground: true },
        },
      ]);
    }

    const slots = computeReminderSlots(input.settings);
    const lastCallSlot = computeLastCallSlot(input.settings, slots);
    const soundEnabled = isSoundEnabled();
    const title =
      input.language === 'en'
        ? `${input.petName} is waiting for a glass`
        : `${input.petName} está esperando um copo`;
    const body =
      input.language === 'en'
        ? 'Tap to log a glass of water and keep your streak going.'
        : 'Toque para registrar um copo de água e manter sua constância.';

    for (const slot of slots) {
      await notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: soundEnabled,
          categoryIdentifier: REMINDER_CATEGORY_ID,
          data: { type: 'hydration-reminder' },
        },
        trigger: {
          type: 'daily',
          hour: slot.hour,
          minute: slot.minute,
          ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
        },
      });
    }

    if (lastCallSlot) {
      const lastCallTitle =
        input.language === 'en'
          ? `Gentle reminder before quiet hours`
          : `Um lembrete gentil antes de descansar`;
      const lastCallBody =
        input.language === 'en'
          ? `One glass keeps ${input.petName} happy before the day wraps up.`
          : `Um copo já mantém ${input.petName} animado antes do fim do dia.`;
      await notifications.scheduleNotificationAsync({
        content: {
          title: lastCallTitle,
          body: lastCallBody,
          sound: soundEnabled,
          categoryIdentifier: REMINDER_CATEGORY_ID,
          data: { type: 'hydration-last-call' },
        },
        trigger: {
          type: 'daily',
          hour: lastCallSlot.hour,
          minute: lastCallSlot.minute,
          ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
        },
      });
    }

    return slots.length + (lastCallSlot ? 1 : 0);
  } catch {
    return 0;
  }
}
