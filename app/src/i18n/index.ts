import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ar from "./locales/ar.json";

// Localize numbers in prose, preserving machine identifiers and URLs.
const digits = new Intl.NumberFormat('ar-OM-u-nu-arab', { useGrouping: false });
void i18n.use({
  type: 'postProcessor',
  name: 'displayDigits',
  process(value: string, _key: unknown, _options: unknown, translator: { language?: string }) {
    if (translator.language !== 'ar') return value;
    return value.replace(/https?:\/\/\S+|[A-Za-z][A-Za-z_0-9.-]*|[0-9٠-٩]/g, part => {
      if (part.length !== 1 || /[a-z]/i.test(part)) return part;
      return digits.format(part >= '٠' ? part.charCodeAt(0) - 1632 : Number(part));
    });
  },
}).use(initReactI18next).init({
  postProcess: ['displayDigits'],
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: document.documentElement.lang === "ar" ? "ar" : "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;
