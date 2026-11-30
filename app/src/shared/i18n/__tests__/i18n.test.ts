import * as Localization from 'expo-localization';

import i18n, { resolveSystemLanguage } from '@/shared/i18n';
import en from '@/shared/i18n/locales/en.json';
import ptBR from '@/shared/i18n/locales/pt-BR.json';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys.sort();
}

describe('i18n configuration and bilingual locales', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  it('resolves system language between pt-BR and en', () => {
    expect(resolveSystemLanguage()).toBe('pt-BR');

    jest.spyOn(Localization, 'getLocales').mockReturnValue([
      {
        languageTag: 'en-US',
        languageCode: 'en',
        languageScriptCode: null,
        languageRegionCode: 'US',
        languageCurrencyCode: 'USD',
        languageCurrencySymbol: '$',
        textDirection: 'ltr',
        digitGroupingSeparator: ',',
        decimalSeparator: '.',
        measurementSystem: 'us',
        currencyCode: 'USD',
        currencySymbol: '$',
        regionCode: 'US',
        temperatureUnit: 'fahrenheit',
      },
    ]);
    expect(resolveSystemLanguage()).toBe('en');

    jest.spyOn(Localization, 'getLocales').mockReturnValue([
      {
        languageTag: 'es-ES',
        languageCode: 'es',
        languageScriptCode: null,
        languageRegionCode: 'ES',
        languageCurrencyCode: 'EUR',
        languageCurrencySymbol: '€',
        textDirection: 'ltr',
        digitGroupingSeparator: '.',
        decimalSeparator: ',',
        measurementSystem: 'metric',
        currencyCode: 'EUR',
        currencySymbol: '€',
        regionCode: 'ES',
        temperatureUnit: 'celsius',
      },
    ]);
    expect(resolveSystemLanguage()).toBe('pt-BR');
  });

  it('keeps identical translation keys across pt-BR.json and en.json including all API error codes', () => {
    const ptKeys = collectKeys(ptBR as unknown as Record<string, unknown>);
    const enKeys = collectKeys(en as unknown as Record<string, unknown>);

    expect(ptKeys).toEqual(enKeys);

    const requiredErrorKeys = [
      'errors.INVALID_CREDENTIALS',
      'errors.EMAIL_ALREADY_EXISTS',
      'errors.INVALID_OAUTH_TOKEN',
      'errors.INVALID_VERIFICATION_TOKEN',
      'errors.INVALID_REFRESH_TOKEN',
      'errors.RATE_LIMITED',
      'errors.ACCOUNT_DELETED',
      'errors.MISSING_REQUIRED_CONSENTS',
      'errors.UNAUTHORIZED',
      'errors.VALIDATION_ERROR',
      'errors.NETWORK_ERROR',
      'errors.UNKNOWN_ERROR',
    ];

    for (const key of requiredErrorKeys) {
      expect(ptKeys).toContain(key);
      expect(enKeys).toContain(key);
    }
  });
});
