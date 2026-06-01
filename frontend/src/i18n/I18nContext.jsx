import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translations, SUPPORTED_LOCALES, DEFAULT_LOCALE, detectLocale } from "@/i18n/translations";

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [locale, setLocale] = useState(DEFAULT_LOCALE);

  useEffect(() => {
    setLocale(detectLocale());
  }, []);

  const changeLocale = useCallback((next) => {
    if (!SUPPORTED_LOCALES.includes(next)) return;
    setLocale(next);
    try {
      localStorage.setItem("vintago_locale", next);
      document.documentElement.lang = next;
    } catch {}
  }, []);

  useEffect(() => {
    try {
      document.documentElement.lang = locale;
    } catch {}
  }, [locale]);

  const t = useMemo(() => {
    const dict = translations[locale] || translations[DEFAULT_LOCALE];
    return (path, ...args) => {
      const parts = path.split(".");
      let node = dict;
      for (const p of parts) {
        if (node == null) break;
        node = node[p];
      }
      if (node == null) {
        // Fallback to English
        let fb = translations[DEFAULT_LOCALE];
        for (const p of parts) {
          if (fb == null) break;
          fb = fb[p];
        }
        node = fb;
      }
      if (typeof node === "function") return node(...args);
      return node != null ? node : path;
    };
  }, [locale]);

  const value = useMemo(
    () => ({ locale, setLocale: changeLocale, t, locales: SUPPORTED_LOCALES }),
    [locale, changeLocale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
