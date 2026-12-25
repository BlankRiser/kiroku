import { defaultLang, type Locale, showDefaultLang, ui, type UiKey } from "./ui";

export function getLangFromUrl(url: URL): Locale {
  const [, lang] = url.pathname.split("/");
  if (lang && lang in ui) {
    return lang as Locale;
  }
  return defaultLang;
}

export function useTranslations(lang: Locale) {
  return function t(key: UiKey): string {
    return ui[lang][key] ?? ui[defaultLang][key];
  };
}

export function useTranslatedPath(lang: Locale) {
  return function translatePath(path: string, targetLang: Locale = lang): string {
    if (!showDefaultLang && targetLang === defaultLang) {
      return path;
    }
    return `/${targetLang}${path}`;
  };
}
