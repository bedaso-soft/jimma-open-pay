import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { en } from './locales/en';
import { om } from './locales/om';

export type AppLanguage = 'en' | 'om';

const STORAGE_KEY = 'jop.language';

function detectDeviceLanguage(): AppLanguage {
  const code = getLocales()[0]?.languageCode;
  return code === 'om' ? 'om' : 'en';
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    om: { translation: om },
  },
  lng: detectDeviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

// Restore the language the user chose last time, if any.
AsyncStorage.getItem(STORAGE_KEY)
  .then((saved) => {
    if (saved === 'en' || saved === 'om') {
      return i18n.changeLanguage(saved);
    }
  })
  .catch(() => {
    // Storage problems must never block the app from starting.
  });

/** Called from the language setting in Profile (built in a later step). */
export async function setAppLanguage(language: AppLanguage): Promise<void> {
  await i18n.changeLanguage(language);
  await AsyncStorage.setItem(STORAGE_KEY, language);
}

export default i18n;
