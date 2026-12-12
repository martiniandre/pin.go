import { computeReminderSlots, isInsideQuietHours } from '../lib/localReminders';

describe('localReminders (RF-35, RF-36)', () => {
  it('respects overnight quiet hours and the safety cap of 6 reminders/day', () => {
    expect(isInsideQuietHours(23 * 60, '22:00', '07:00')).toBe(true);
    expect(isInsideQuietHours(6 * 60 + 30, '22:00', '07:00')).toBe(true);
    expect(isInsideQuietHours(9 * 60, '22:00', '07:00')).toBe(false);

    const slots = computeReminderSlots({
      enabled: true,
      kind: 'fixed',
      times: ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '23:00'],
      interval_minutes: 120,
      interval_start: '08:00',
      interval_end: '20:00',
      quiet_start: '22:00',
      quiet_end: '07:00',
      max_per_day: 8,
      max_allowed_per_day: 6,
    });

    expect(slots).toHaveLength(6);
    expect(slots[0]).toEqual({ hour: 8, minute: 0 });
    expect(slots[5]).toEqual({ hour: 18, minute: 0 });
  });

  it('returns empty slots when disabled', () => {
    const slots = computeReminderSlots({
      enabled: false,
      kind: 'interval',
      times: [],
      interval_minutes: 120,
      interval_start: '09:00',
      interval_end: '19:00',
      quiet_start: '22:00',
      quiet_end: '07:00',
      max_per_day: 5,
      max_allowed_per_day: 6,
    });
    expect(slots).toEqual([]);
  });
});
