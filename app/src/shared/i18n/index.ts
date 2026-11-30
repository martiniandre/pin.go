import * as Localization from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';

export const SUPPORTED_LANGUAGES = ['pt-BR', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function resolveSystemLanguage(): SupportedLanguage {
  const locales = Localization.getLocales();
  const primary = locales[0];
  const languageCode = primary?.languageCode?.toLowerCase();
  if (languageCode === 'en') {
    return 'en';
  }
  return 'pt-BR';
}

const i18n = createInstance();

void i18n.use(initReactI18next).init({
  initAsync: false,
  resources: {
    'pt-BR': { translation: ptBR },
    en: { translation: en },
  },
  lng: resolveSystemLanguage(),
  fallbackLng: 'pt-BR',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
