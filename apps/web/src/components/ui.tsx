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
      className="inline-flex items-center rounded-full border border-[#286344]/15 bg-[#F7FAF4] p-0.5 shadow-2xs"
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
            className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#286344] ${
              active
                ? 'bg-[#286344] text-white shadow-xs'
                : 'text-[#20352B]/80 hover:bg-white hover:text-[#286344]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function BrandMark({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="12" fill="#286344" />
      <circle cx="30" cy="10" r="4" fill="#F5C66B" opacity="0.9" />
      <path
        d="M20 8C20 8 12.5 16.8 12.5 22.5C12.5 26.642 15.858 30 20 30C24.142 30 27.5 26.642 27.5 22.5C27.5 16.8 20 8 20 8Z"
        fill="#F7FAF4"
      />
      <path
        d="M16.2 22.8C16.2 24.9 17.9 26.6 20 26.6"
        stroke="#8DBF67"
        strokeWidth="2.4"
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
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
}) {
  const styles =
    variant === 'primary'
      ? 'bg-[#286344] text-white shadow-xs hover:bg-[#1D4C33] active:scale-[0.99]'
      : variant === 'secondary'
        ? 'bg-[#8DBF67] text-[#20352B] hover:bg-[#7DB256] active:scale-[0.99]'
        : variant === 'ghost'
          ? 'text-[#286344] hover:bg-[#286344]/8'
          : 'border border-[#286344]/25 bg-white text-[#20352B] hover:border-[#286344]/45 hover:bg-[#F7FAF4]';

  return (
    <button
      {...props}
      className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#286344] ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function StatusChip({
  label,
  tone = 'green',
}: {
  label: string;
  tone?: 'green' | 'amber' | 'neutral' | 'red';
}) {
  const cls =
    tone === 'green'
      ? 'bg-[#8DBF67]/20 text-[#20352B] border-[#8DBF67]/40'
      : tone === 'amber'
        ? 'bg-[#F5C66B]/30 text-[#20352B] border-[#F5C66B]/60'
        : tone === 'red'
          ? 'bg-red-50 text-red-800 border-red-200'
          : 'bg-[#286344]/8 text-[#286344] border-[#286344]/15';

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>
      {label}
    </span>
  );
}
