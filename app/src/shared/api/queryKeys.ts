export const SHARED_QUERY_KEYS = {
  pet: ['pet'] as const,
  goal: ['goal'] as const,
  containers: ['containers'] as const,
  reminders: ['reminders'] as const,
  historyRoot: ['history'] as const,
  history: (days: number) => ['history', days] as const,
  wakeUpNotice: ['pet', 'wake-up-notice'] as const,
  subscription: ['subscription'] as const,
  dashboard: (month?: string) => ['dashboard', month ?? 'current'] as const,
};
