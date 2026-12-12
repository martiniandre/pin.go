import * as Localization from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { offlineStorage } from '@/shared/lib/offlineStorage';

import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';

export const SUPPORTED_LANGUAGES = ['pt-BR', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

const LANGUAGE_STORAGE_KEY = 'pingo.app.language';

export function resolveSystemLanguage(): SupportedLanguage {
  const locales = Localization.getLocales();
  const primary = locales[0];
  const languageCode = primary?.languageCode?.toLowerCase();
  if (languageCode === 'en') {
    return 'en';
  }
  return 'pt-BR';
}

export function getStoredLanguage(): SupportedLanguage | null {
  try {
    const raw = offlineStorage.getString(LANGUAGE_STORAGE_KEY);
    if (raw === 'pt-BR' || raw === 'en') {
      return raw;
    }
  } catch {
    // Ignore storage read issues during early boot.
  }
  return null;
}

export function normalizeLanguage(lang?: string | null): SupportedLanguage {
  return lang?.toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
}

const i18n = createInstance();

void i18n.use(initReactI18next).init({
  initAsync: false,
  resources: {
    'pt-BR': { translation: ptBR },
    en: { translation: en },
  },
  lng: getStoredLanguage() ?? resolveSystemLanguage(),
  fallbackLng: 'pt-BR',
  interpolation: {
    escapeValue: false,
  },
});

export async function setAppLanguage(language: SupportedLanguage): Promise<void> {
  try {
    offlineStorage.set(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore persistence errors and still update active in-memory language.
  }
  await i18n.changeLanguage(language);
}

export default i18n;
