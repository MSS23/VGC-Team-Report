"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { ReactNode } from "react";
import React from "react";
import en from "./translations/en";
import type { TranslationKeys } from "./translations/en";
import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

// Supported languages — the 7 official Pokemon game languages
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "fr", label: "Français" },
  { code: "it", label: "Italiano" },
  { code: "es", label: "Español" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "zh", label: "中文" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

// Lazy-load translation modules to avoid bundling all languages upfront
const translationLoaders: Record<LanguageCode, () => Promise<{ default: TranslationKeys }>> = {
  en: () => import("./translations/en"),
  fr: () => import("./translations/fr"),
  it: () => import("./translations/it"),
  es: () => import("./translations/es"),
  ja: () => import("./translations/ja"),
  ko: () => import("./translations/ko"),
  zh: () => import("./translations/zh"),
};

interface I18nContextValue {
  language: LanguageCode;
  setLanguage: (code: LanguageCode) => void;
  t: TranslationKeys;
}

const I18nContext = createContext<I18nContextValue>({
  language: "en",
  setLanguage: () => {},
  t: en,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>("en");
  const [translations, setTranslations] = useState<TranslationKeys>(en);

  // Load saved language on mount
  useEffect(() => {
    const saved = readStorage(STORAGE_KEYS.reportLang) as LanguageCode | null;
    if (saved && translationLoaders[saved]) {
      document.documentElement.lang = saved;
      translationLoaders[saved]().then((mod) => {
        setLanguageState(saved);
        setTranslations(mod.default);
      });
    }
  }, []);

  const setLanguage = useCallback((code: LanguageCode) => {
    setLanguageState(code);
    writeStorage(STORAGE_KEYS.reportLang, code);
    if (code === "en") {
      setTranslations(en);
    } else {
      translationLoaders[code]().then((mod) => setTranslations(mod.default));
    }
    // Update html lang attribute
    document.documentElement.lang = code;
  }, []);

  // Fall back to English when a localised value is missing or an empty-string
  // stub. The non-English translation files ship stubs like `shareModalTitle: ""`
  // and would otherwise render blank UI for fr/es/it/ja/ko/zh users.
  const tWithFallback = React.useMemo(() => {
    if (translations === en) return en;
    return new Proxy(translations as Record<string, string>, {
      get(target, prop: string) {
        const v = target[prop];
        if (typeof v === "string" && v.length > 0) return v;
        return (en as unknown as Record<string, string>)[prop];
      },
    }) as TranslationKeys;
  }, [translations]);

  const value = React.useMemo(
    () => ({ language, setLanguage, t: tWithFallback }),
    [language, setLanguage, tWithFallback]
  );

  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useTranslation() {
  return useContext(I18nContext);
}
