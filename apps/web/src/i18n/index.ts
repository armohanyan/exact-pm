import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { moduleI18n } from '@/modules';
import { common } from './common';

const lng = localStorage.getItem('lang') ?? 'hy';
const resources: Record<string, Record<string, object>> = { hy: { common: common.hy }, ru: { common: common.ru }, en: { common: common.en } };
for (const [ns, dict] of Object.entries(moduleI18n)) {
  for (const l of ['hy', 'ru', 'en'] as const) resources[l][ns] = dict[l];
}

void i18n.use(initReactI18next).init({
  resources,
  lng,
  fallbackLng: ['en', 'hy'],
  defaultNS: 'common',
  // Module namespaces fall back to common, so t('actions.save') works everywhere.
  fallbackNS: 'common',
  interpolation: { escapeValue: false },
});
i18n.on('languageChanged', (l) => {
  localStorage.setItem('lang', l);
  document.documentElement.lang = l;
});
document.documentElement.lang = lng;

export default i18n;
