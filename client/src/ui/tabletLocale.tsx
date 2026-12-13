import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { german } from './tablet.de';

export type TabletLanguage = 'de-DE' | 'en';
type MessageValue = string | number | null | undefined;
export type Translate = (message: string, ...values: MessageValue[]) => string;
export function tabletLanguage(value: string | null): TabletLanguage {
  return value === 'en' ? 'en' : 'de-DE';
}

export function translateTablet(language: TabletLanguage, message: string, ...values: MessageValue[]): string {
  const phrase = language === 'de-DE' && Object.hasOwn(german, message) ? german[message] : message;
  return phrase.replace(/\{\{(\d+)\}\}/g, (original, index) => {
    const value = values[Number(index)];
    if (value === undefined) return original;
    return typeof value === 'number' && language === 'de-DE' ? value.toLocaleString(language) : String(value);
  });
}

function makeLocale(language: TabletLanguage, tablet: boolean) {
  const locale = tablet ? language : undefined;
  const t: Translate = (key, ...values) => translateTablet(language, key, ...values);
  const timestamp = new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
    ...(language === 'de-DE' ? { hourCycle: 'h23' as const } : {}),
  });
  return { language, locale, t, timestamp };
}

const TabletLocale = createContext(makeLocale('en', false));

export function TabletLocaleProvider({ children, officeLanguage }: { children: ReactNode; officeLanguage: 'de' | 'en' }) {
  const value = useMemo(() => makeLocale(tabletLanguage(officeLanguage), true), [officeLanguage]);
  return <TabletLocale.Provider value={value}>{children}</TabletLocale.Provider>;
}

export const useTabletLocale = () => useContext(TabletLocale);
