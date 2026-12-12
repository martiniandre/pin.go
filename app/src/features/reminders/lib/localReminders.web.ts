import type { PetState, ReminderSettingsResponse } from '@/shared/api/types';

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
