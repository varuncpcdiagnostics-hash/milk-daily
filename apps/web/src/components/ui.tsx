'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { Locale } from '@milk/contracts';
import { normalizeLocale, t } from '@milk/i18n';

const STORAGE_KEY = 'nila_locale';

export function useAppLocale() {
  const [locale, setLocaleState] = useState<Locale>('en');

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      setLocaleState(normalizeLocale(saved));
    }
  }, []);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
  };

  return {
    locale,
    setLocale,
    tr: (key: string, params?: Record<string, string | number>) => t(locale, key, params),
  };
}

export function LanguageSwitcher({
  locale,
  onChange,
}: {
  locale: Locale;
  onChange: (next: Locale) => void;
}) {
  const options: Array<{ code: Locale; label: string }> = [
    { code: 'en', label: 'EN' },
    { code: 'ta', label: 'தமிழ்' },
    { code: 'ml', label: 'മലയാളം' },
  ];

  return (
    <div
      className="inline-flex items-center rounded-full border border-[#286344]/20 bg-white p-0.5 shadow-xs"
      role="group"
      aria-label="Language switcher"
    >
      {options.map((opt) => {
        const active = locale === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => onChange(opt.code)}
            className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#286344] ${
              active
                ? 'bg-[#286344] text-white'
                : 'text-[#20352B] hover:bg-[#8DBF67]/20'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function BrandMark() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="10" fill="#286344" />
      <path
        d="M18 7C18 7 11 15.2 11 20.5C11 24.366 14.134 27.5 18 27.5C21.866 27.5 25 24.366 25 20.5C25 15.2 18 7 18 7Z"
        fill="#F7FAF4"
      />
      <path
        d="M14.5 21C14.5 22.933 16.067 24.5 18 24.5"
        stroke="#8DBF67"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Button({
  children,
  variant = 'primary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'outline';
}) {
  const styles =
    variant === 'primary'
      ? 'bg-[#286344] text-white hover:bg-[#1f4e35]'
      : variant === 'secondary'
        ? 'bg-[#8DBF67] text-[#20352B] hover:bg-[#7eb158]'
        : 'border border-[#286344]/30 bg-white text-[#20352B] hover:bg-[#F7FAF4]';

  return (
    <button
      {...props}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#286344] ${styles} ${className}`}
    >
      {children}
    </button>
  );
}
