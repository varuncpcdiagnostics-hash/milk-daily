'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BrandMark, Button, LanguageSwitcher, useAppLocale } from '@/components/ui';

export default function AdminLoginPage() {
  const router = useRouter();
  const { locale, setLocale, tr } = useAppLocale();
  const [identifier, setIdentifier] = useState('owner@pilot.example');
  const [password, setPassword] = useState('PilotDev!2026');
  const [mfaProof, setMfaProof] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ identifier, password, mfaProof: mfaProof || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(tr(json?.error?.messageKey ?? 'error.unauthorized'));
      } else {
        router.push('/admin');
        router.refresh();
      }
    } catch {
      setError(tr('error.generic'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7FAF4] p-4">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-[#286344]/15 bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <h1 className="text-lg font-bold text-[#286344]">{tr('auth.staffTitle')}</h1>
              <p className="text-xs text-[#20352B]/65">{tr('brand.name')}</p>
            </div>
          </div>
          <LanguageSwitcher locale={locale} onChange={setLocale} />
        </div>

        <div className="rounded-xl bg-[#F5C66B]/25 p-3 text-xs text-[#20352B]">
          Dev seed accounts (non-production only): <code>owner@pilot.example</code>,{' '}
          <code>ops@pilot.example</code>, <code>finance@pilot.example</code> (password:{' '}
          <code>PilotDev!2026</code>)
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1 text-xs font-semibold">
            <span>{tr('auth.identifierLabel')}</span>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#286344]/25 px-3 text-sm"
              required
            />
          </label>
          <label className="block space-y-1 text-xs font-semibold">
            <span>{tr('auth.passwordLabel')}</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#286344]/25 px-3 text-sm"
              required
            />
          </label>
          <label className="block space-y-1 text-xs font-semibold">
            <span>{tr('auth.mfaLabel')}</span>
            <input
              type="text"
              value={mfaProof}
              onChange={(e) => setMfaProof(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#286344]/25 px-3 text-sm"
            />
          </label>
          {error && <p className="text-xs font-medium text-red-700">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">
            {tr('action.login')}
          </Button>
        </form>

        <div className="text-center">
          <Link href="/" className="text-xs font-semibold text-[#286344] hover:underline">
            ← {tr('nav.home')}
          </Link>
        </div>
      </div>
    </div>
  );
}
