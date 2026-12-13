import { useCallback } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { translations } from '../../i18n/translations';

type Key = keyof typeof translations.en.collectorUi;

// Keep the translator stable across GPS updates and other unrelated renders.
export function useCollectorText() {
  const { language } = useLanguage();
  return useCallback((key: Key, values?: Record<string, string | number>) => {
    const template = translations[language].collectorUi[key];
    return values ? template.replace(/\{(\w+)\}/g, (token, name) => String(values[name] ?? token)) : template;
  }, [language]);
}
