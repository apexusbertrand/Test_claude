import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { Localized } from '@/data/types';
import { en } from './en';
import { fr, type Strings } from './fr';

const languages = {
  fr: { label: 'Français', strings: fr },
  en: { label: 'English', strings: en },
} satisfies Record<string, { label: string; strings: Strings }>;

export type Locale = keyof typeof languages;
export const localeList = Object.entries(languages).map(([id, l]) => ({ id: id as Locale, label: l.label }));

const STORAGE_KEY = 'mpe.locale';
const isLocale = (value: unknown): value is Locale => typeof value === 'string' && value in languages;

/** Langue du téléphone, ou l'anglais si on ne l'a pas (LNG-02). */
function deviceLocale(): Locale {
  const code = getLocales()[0]?.languageCode;
  return isLocale(code) ? code : 'en';
}

type I18n = {
  s: Strings;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Texte saisi par l'école : langue choisie, sinon le français signalé « non traduit » (LNG-04). */
  tr: (text: Localized) => { text: string; missing: boolean };
};

const Context = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setState] = useState<Locale>(deviceLocale);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => { if (isLocale(saved)) setState(saved); }, () => {});
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo<I18n>(() => ({
    s: languages[locale].strings,
    locale,
    setLocale,
    tr: (text) => {
      const own = text[locale]?.trim();
      const french = text.fr?.trim() ?? '';
      return own ? { text: own, missing: false } : { text: french, missing: french !== '' };
    },
  }), [locale, setLocale]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error('I18nProvider manquant');
  return value;
}
