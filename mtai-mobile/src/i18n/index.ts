import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import sw from './sw';

/**
 * English is the default; Swahili is an option (Phase 9 decision). Keys are the
 * English text itself, so an untranslated string simply shows in English.
 */
export const LOCALE_KEY = 'mtai_locale';
export type Lang = 'en' | 'sw';

void i18n.use(initReactI18next).init({
  resources: { en: { translation: {} }, sw: { translation: sw } },
  lng: 'en',
  fallbackLng: 'en',
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  returnEmptyString: false,
});

export async function loadSavedLanguage() {
  try {
    const saved = await AsyncStorage.getItem(LOCALE_KEY);
    if (saved === 'sw' || saved === 'en') await i18n.changeLanguage(saved);
  } catch {}
}

export async function setLanguage(lng: Lang) {
  await i18n.changeLanguage(lng);
  try {
    await AsyncStorage.setItem(LOCALE_KEY, lng);
  } catch {}
}

export const currentLanguage = (): Lang => (i18n.language === 'sw' ? 'sw' : 'en');

export default i18n;
