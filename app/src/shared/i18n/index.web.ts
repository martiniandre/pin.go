import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { offlineStorage } from '@/shared/lib/offlineStorage';

import ptBR from './locales/pt-BR.json';

export const SUPPORTED_LANGUAGES = ['pt-BR', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

const LANGUAGE_STORAGE_KEY = 'pingo.app.language';

export function resolveSystemLanguage(): SupportedLanguage {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    if (navigator.language.toLowerCase().startsWith('en')) {
      return 'en';
    }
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

let englishLoaded = false;

async function ensureEnglishLoaded(): Promise<void> {
  if (englishLoaded) {
    return;
  }
  const mod = await import('./locales/en.json');
  i18n.addResourceBundle('en', 'translation', mod.default, true, true);
  englishLoaded = true;
}

const originalChangeLanguage = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = (async (
  lng?: string,
  callback?: Parameters<typeof originalChangeLanguage>[1],
) => {
  if (lng === 'en') {
    await ensureEnglishLoaded();
  }
  return originalChangeLanguage(lng, callback);
}) as typeof i18n.changeLanguage;

const detectedLanguage = getStoredLanguage() ?? resolveSystemLanguage();

void i18n.use(initReactI18next).init({
  initAsync: false,
  resources: {
    'pt-BR': { translation: ptBR },
  },
  lng: 'pt-BR',
  fallbackLng: 'pt-BR',
  interpolation: {
    escapeValue: false,
  },
});

if (typeof window !== 'undefined' && detectedLanguage === 'en') {
  void i18n.changeLanguage('en');
}

export async function setAppLanguage(language: SupportedLanguage): Promise<void> {
  try {
    offlineStorage.set(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore persistence errors and still update active in-memory language.
  }
  await i18n.changeLanguage(language);
}

export default i18n;
