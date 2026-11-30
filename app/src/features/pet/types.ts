export const PET_COLORS = ['blue', 'teal', 'lilac', 'orange'] as const;
export type PetColor = (typeof PET_COLORS)[number];

export const PET_STATES = ['happy', 'tired', 'sleepy', 'fainted', 'paused'] as const;
export type PetState = (typeof PET_STATES)[number];

export type PetVisualEvent = 'celebrate' | 'wake_up' | 'calm' | null;

export const DEFAULT_MAX_LIVES = 4;
