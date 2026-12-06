import { formatTimeHHmm, parseUtcIsoDate } from '../utils/formatters';

describe('water-log UTC to local time formatters', () => {
  it('parses UTC ISO timestamps with or without trailing Z identically', () => {
    const withZ = parseUtcIsoDate('2026-12-06T14:30:00Z');
    const withoutZ = parseUtcIsoDate('2026-12-06T14:30:00');
    expect(withZ.getTime()).toBe(Date.UTC(2026, 11, 6, 14, 30, 0));
    expect(withoutZ.getTime()).toBe(withZ.getTime());
  });

  it('formats a backend UTC timestamp into the user local timezone', () => {
    expect(formatTimeHHmm('2026-12-06T14:30:00Z', 'pt-BR', 'America/Sao_Paulo')).toBe('11:30');
    expect(formatTimeHHmm('2026-12-06T14:30:00', 'pt-BR', 'America/Sao_Paulo')).toBe('11:30');
    expect(formatTimeHHmm('2026-12-06T14:30:00Z', 'en-US', 'UTC')).toBe('14:30');
  });
});
