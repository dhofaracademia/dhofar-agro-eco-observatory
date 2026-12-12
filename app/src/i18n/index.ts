import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ar from "./locales/ar.json";

// Only opt-in date/step copy uses digit substitution. Never rewrite IDs or coordinates.
const digits = new Intl.NumberFormat('ar-OM-u-nu-arab', { useGrouping:false });
void i18n.use({
  type:'postProcessor', name:'displayDigits',
  process(value:string, key:string | string[]) {
    const name = Array.isArray(key) ? key[0] : key;
    if (i18n.language !== 'ar' || !/^simple\.(steps\.|freshness$|scheduleUnconfirmed$|staleCheck$)/.test(name)) return value;
    return value.replace(/[0-9]/g, digit => digits.format(Number(digit)));
  },
}).use(initReactI18next).init({
  postProcess: ['displayDigits'],
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: typeof document !== "undefined" && document.documentElement.lang === "ar" ? "ar" : "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;
