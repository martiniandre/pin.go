import type { PetState, ReminderSettingsResponse } from '@/shared/api/types';

export const REMINDER_CATEGORY_ID = 'pingo-reminder-actions';
export const REMINDER_ACTION_LOG_CUP = 'log-cup';
export const REMINDER_ACTION_LOG_BOTTLE = 'log-bottle';

export async function cancelAllLocalReminders(): Promise<void> {
  // No local notifications on Web.
}

export async function syncLocalReminders(_input: {
  settings: ReminderSettingsResponse;
  petName: string;
  petState: PetState;
  language: 'pt-BR' | 'en';
}): Promise<number> {
  return 0;
}
