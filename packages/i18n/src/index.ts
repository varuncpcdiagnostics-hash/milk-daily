import type { Locale } from '@milk/contracts';
import en from '../locales/en.json';
import ta from '../locales/ta.json';
import ml from '../locales/ml.json';

export type MessageDictionary = typeof en;
export type MessageKey = keyof MessageDictionary;

const dictionaries: Record<Locale, Record<string, string>> = {
  en,
  ta,
  ml,
};

export const INTL_LOCALE_TAG: Record<Locale, string> = {
  en: 'en-IN',
  ta: 'ta-IN',
  ml: 'ml-IN',
};

export function normalizeLocale(value?: string | null): Locale {
  if (!value) return 'en';
  const short = value.toLowerCase().slice(0, 2);
  if (short === 'ta' || short === 'ml' || short === 'en') {
    return short;
  }
  return 'en';
}

export function t(
  locale: Locale,
  key: MessageKey | string,
  params?: Record<string, string | number>
): string {
  const dict = dictionaries[locale] ?? dictionaries.en;
  const fallback = dictionaries.en[key as MessageKey];
  const template = dict[key] ?? fallback ?? key;

  if (!params) return template;

  return template.replace(/\{(\w+)\}/g, (_, paramKey: string) => {
    const val = params[paramKey];
    return val === undefined ? `{${paramKey}}` : String(val);
  });
}

export function formatInrPaise(paise: bigint | number | string, locale: Locale = 'en'): string {
  const valueBigInt = typeof paise === 'bigint' ? paise : BigInt(paise);
  const rupees = Number(valueBigInt) / 100;
  return new Intl.NumberFormat(INTL_LOCALE_TAG[locale], {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: valueBigInt % 100n === 0n ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatBusinessDate(isoDate: string, locale: Locale = 'en'): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat(INTL_LOCALE_TAG[locale], {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(utcMidday);
}

export function getTranslationCompleteness(): Record<Locale, { total: number; present: number; missing: string[] }> {
  const enKeys = Object.keys(en);
  const result = {} as Record<Locale, { total: number; present: number; missing: string[] }>;

  (['en', 'ta', 'ml'] as const).forEach((loc) => {
    const dict = dictionaries[loc];
    const missing = enKeys.filter((k) => !dict[k] || dict[k].trim().length === 0);
    result[loc] = {
      total: enKeys.length,
      present: enKeys.length - missing.length,
      missing,
    };
  });

  return result;
}
