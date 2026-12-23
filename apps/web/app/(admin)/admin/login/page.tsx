'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BrandMark, Button, LanguageSwitcher, useAppLocale } from '@/components/ui';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';

export default function AdminLoginPage() {
  const router = useRouter();
  const { locale, setLocale, tr } = useAppLocale();
  const [identifier, setIdentifier] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="grid min-h-screen bg-[#F7FAF4] lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="hidden flex-col justify-between bg-[#286344] p-10 text-white lg:col-span-5 lg:flex">
        <div className="flex items-center gap-3">
          <BrandMark size={44} />
          <div>
            <div className="text-lg font-bold">{tr('brand.name')}</div>
            <div className="text-xs text-white/75">{tr('nav.admin')}</div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#F5C66B]">
            <ShieldCheck className="h-4 w-4" />
            Scoped RBAC & Append-Only Audit
          </div>
          <h2 className="text-3xl font-extrabold leading-tight">
            Chennai Operations & Distribution Control
          </h2>
          <p className="text-sm leading-relaxed text-white/80">
            Role-gated access for Owner, Operations Admin, Warehouse, Distribution Manager, Procurement & QC, Finance, and Support teams.
          </p>
        </div>

        <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-xs leading-relaxed text-white/85">
          Demo Pilot Zones: Kodambakkam (600024) · T. Nagar (600017) · Velachery (600042)
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex flex-col items-center justify-center p-4 sm:p-8 lg:col-span-7">
        <div className="w-full max-w-md space-y-6 rounded-3xl border border-[#286344]/12 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="lg:hidden">
                <BrandMark />
              </div>
              <div>
                <h1 className="text-xl font-bold text-[#20352B]">{tr('auth.staffTitle')}</h1>
                <p className="text-xs text-[#20352B]/65">{tr('brand.name')}</p>
              </div>
            </div>
            <LanguageSwitcher locale={locale} onChange={setLocale} />
          </div>

          <div className="rounded-2xl border border-[#F5C66B]/60 bg-[#F5C66B]/20 p-3.5 text-xs leading-relaxed text-[#20352B]">
            <div>
              <strong>Admin login:</strong> <code>admin</code> / <code>admin123</code>
            </div>
            <div className="mt-1 text-[#20352B]/75">
              Scoped test roles: <code>ops@pilot.example</code>, <code>warehouse@pilot.example</code>,{' '}
              <code>finance@pilot.example</code> (<code>PilotDev!2026</code>)
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>{tr('auth.identifierLabel')}</span>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#286344]/20 px-3.5 text-sm outline-none transition focus:border-[#286344] focus:ring-2 focus:ring-[#286344]/15"
                required
              />
            </label>

            <label className="block space-y-1.5 text-xs font-semibold">
              <span>{tr('auth.passwordLabel')}</span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[#286344]/20 pr-11 pl-3.5 text-sm outline-none transition focus:border-[#286344] focus:ring-2 focus:ring-[#286344]/15"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#20352B]/60 hover:bg-[#F7FAF4]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold">
              <span>{tr('auth.mfaLabel')}</span>
              <input
                type="text"
                value={mfaProof}
                onChange={(e) => setMfaProof(e.target.value)}
                placeholder="Optional in pilot"
                className="min-h-[46px] w-full rounded-xl border border-[#286344]/20 px-3.5 text-sm outline-none transition focus:border-[#286344]"
              />
            </label>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full min-h-[48px]">
              <Lock className="h-4 w-4" />
              {loading ? 'Signing in...' : tr('action.login')}
            </Button>
          </form>

          <div className="border-t border-[#286344]/10 pt-4 text-center">
            <Link href="/" className="text-xs font-semibold text-[#286344] hover:underline">
              ← {tr('nav.home')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
