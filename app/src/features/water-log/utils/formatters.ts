const HAS_EXPLICIT_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Parses an ISO-8601 timestamp from the backend as UTC (appending 'Z' when omitted)
 * so UI formatters always convert accurately into the user's local device timezone.
 */
export function parseUtcIsoDate(isoString: string): Date {
  const trimmed = isoString.trim();
  if (!trimmed) {
    return new Date(Number.NaN);
  }
  const normalized = HAS_EXPLICIT_TZ_RE.test(trimmed) ? trimmed : `${trimmed}Z`;
  return new Date(normalized);
}

export function formatVolumeNumber(ml: number, language: string): string {
  const rounded = Math.round(ml);
  try {
    return new Intl.NumberFormat(language).format(rounded);
  } catch {
    return String(rounded);
  }
}

export function formatTimeHHmm(isoString: string, language: string, timeZone?: string): string {
  try {
    const date = parseUtcIsoDate(isoString);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat(language, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return '';
  }
}

export function getGreetingTranslationKey(
  date: Date = new Date(),
): 'home.greetingMorning' | 'home.greetingAfternoon' | 'home.greetingEvening' {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) {
    return 'home.greetingMorning';
  }
  if (hour >= 12 && hour < 18) {
    return 'home.greetingAfternoon';
  }
  return 'home.greetingEvening';
}
