export function getUserInitial(
  displayName?: string | null,
  email?: string | null,
): string {
  const candidate = displayName?.trim() || email?.trim() || 'P';
  const firstChar = candidate.charAt(0).toUpperCase();
  return firstChar || 'P';
}

const KNOWN_TIMEZONE_LABELS: Record<string, string> = {
  'America/Sao_Paulo': 'São Paulo',
  'America/Manaus': 'Manaus',
  'America/Fortaleza': 'Fortaleza',
  'America/Recife': 'Recife',
  'America/Belem': 'Belém',
  'America/Cuiaba': 'Cuiabá',
};

export function formatTimezoneLabel(timezone?: string | null): string {
  if (!timezone) {
    return 'São Paulo';
  }
  const known = KNOWN_TIMEZONE_LABELS[timezone];
  if (known) {
    return known;
  }
  const segments = timezone.split('/');
  const city = segments[segments.length - 1] ?? timezone;
  return city.replace(/_/g, ' ');
}

const HAS_EXPLICIT_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export function formatScheduledDate(isoDate: string, language: string): string {
  try {
    const trimmed = isoDate.trim();
    const normalized =
      trimmed.includes('T') && !HAS_EXPLICIT_TZ_RE.test(trimmed) ? `${trimmed}Z` : trimmed;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) {
      return isoDate.slice(0, 10);
    }
    return new Intl.DateTimeFormat(language, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(parsed);
  } catch {
    return isoDate.slice(0, 10);
  }
}
