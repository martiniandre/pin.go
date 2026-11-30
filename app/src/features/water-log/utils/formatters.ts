export function formatVolumeNumber(ml: number, language: string): string {
  const rounded = Math.round(ml);
  try {
    return new Intl.NumberFormat(language).format(rounded);
  } catch {
    return String(rounded);
  }
}

export function formatTimeHHmm(isoString: string, language: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat(language, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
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
