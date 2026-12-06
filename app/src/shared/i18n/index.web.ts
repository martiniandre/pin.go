import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import ptBR from './locales/pt-BR.json';

export const SUPPORTED_LANGUAGES = ['pt-BR', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function resolveSystemLanguage(): SupportedLanguage {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    if (navigator.language.toLowerCase().startsWith('en')) {
      return 'en';
    }
  }
  return 'pt-BR';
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

const detectedLanguage = resolveSystemLanguage();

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

export default i18n;
