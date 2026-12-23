'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { AuthUser, CategoryDto, ProductDto, ServiceabilityResponse } from '@milk/contracts';
import { formatInrPaise, t } from '@milk/i18n';
import { BrandMark, Button, LanguageSwitcher, useAppLocale } from '@/components/ui';
import { MapPin, Milk, ShieldCheck, Smartphone, UserCheck } from 'lucide-react';

export default function StorefrontHomePage() {
  const { locale, setLocale, tr } = useAppLocale();

  const [pin, setPin] = useState('600024');
  const [serviceability, setServiceability] = useState<ServiceabilityResponse | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Customer OTP login panel state
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [phone, setPhone] = useState('+919000000101');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [mockHint, setMockHint] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('123456');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    fetch('/api/v1/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data) setAuthUser(json.data);
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingCatalog(true);
    setCatalogError(null);

    Promise.all([
      fetch(`/api/v1/categories?locale=${locale}`).then((r) => r.json()),
      fetch(
        `/api/v1/products?locale=${locale}${selectedCategory ? `&category=${encodeURIComponent(selectedCategory)}` : ''}`
      ).then((r) => r.json()),
    ])
      .then(([catRes, prodRes]) => {
        if (cancelled) return;
        setCategories(catRes.data ?? []);
        setProducts(prodRes.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setCatalogError(t(locale, 'error.generic'));
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });

    return () => {
      cancelled = true;
    };
  }, [locale, selectedCategory]);

  async function handleCheckPin(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    setCheckingPin(true);
    try {
      const res = await fetch(`/api/v1/serviceability?pin=${encodeURIComponent(pin.trim())}`);
      const json = await res.json();
      if (!res.ok) {
        setPinError(tr(json?.error?.messageKey ?? 'error.validation'));
        setServiceability(null);
      } else {
        setServiceability(json.data);
      }
    } catch {
      setPinError(tr('error.generic'));
    } finally {
      setCheckingPin(false);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/v1/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, purpose: 'CUSTOMER_LOGIN', locale }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(tr(json?.error?.messageKey ?? 'error.validation'));
      } else {
        setChallengeId(json.data.challengeId);
        setMockHint(json.data.mockHint ?? null);
      }
    } catch {
      setAuthError(tr('error.generic'));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeId) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/v1/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ challengeId, code: otpCode, locale }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(tr(json?.error?.messageKey ?? 'error.unauthorized'));
      } else {
        setAuthUser(json.data.user);
        setShowOtpModal(false);
      }
    } catch {
      setAuthError(tr('error.generic'));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    setAuthUser(null);
    setChallengeId(null);
  }

  return (
    <div className="min-h-screen bg-[#F7FAF4] text-[#20352B]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#286344]/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <div className="text-base font-bold text-[#286344]">{tr('brand.name')}</div>
              <div className="text-xs text-[#20352B]/70">{tr('brand.tagline')}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <LanguageSwitcher locale={locale} onChange={setLocale} />
            <Link
              href="/admin"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#286344]/25 px-3 py-1.5 text-xs font-semibold text-[#286344] hover:bg-[#286344]/5"
            >
              <ShieldCheck className="h-4 w-4" />
              {tr('nav.admin')}
            </Link>
            {authUser ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8DBF67]/25 px-3 py-1.5 text-xs font-semibold text-[#20352B]">
                  <UserCheck className="h-3.5 w-3.5 text-[#286344]" />
                  {authUser.name ?? authUser.phoneE164}
                </span>
                <Button variant="outline" onClick={handleLogout} className="min-h-[38px] px-3 py-1 text-xs">
                  {tr('action.logout')}
                </Button>
              </div>
            ) : (
              <Button onClick={() => setShowOtpModal(true)} className="min-h-[40px]">
                <Smartphone className="h-4 w-4" />
                {tr('action.login')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8">
        {/* Hero + Serviceability Checker */}
        <section className="grid gap-6 rounded-3xl border border-[#286344]/15 bg-white p-6 shadow-sm md:grid-cols-12 md:p-8">
          <div className="space-y-4 md:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C66B]/40 px-3 py-1 text-xs font-semibold text-[#20352B]">
              <Milk className="h-3.5 w-3.5 text-[#286344]" />
              Chennai Pilot • Phase 1 Shell
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-[#20352B] sm:text-3xl">
              {tr('storefront.heroTitle')}
            </h1>
            <p className="text-sm leading-relaxed text-[#20352B]/80 sm:text-base">
              {tr('storefront.heroSubtitle')}
            </p>
            <p className="text-xs text-[#20352B]/65">{tr('serviceability.notice')}</p>
          </div>

          <div className="rounded-2xl border border-[#286344]/15 bg-[#F7FAF4] p-5 md:col-span-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#286344]">
              <MapPin className="h-4 w-4" />
              {tr('serviceability.title')}
            </h2>
            <form onSubmit={handleCheckPin} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={tr('serviceability.placeholder')}
                aria-label={tr('serviceability.title')}
                className="min-h-[44px] flex-1 rounded-xl border border-[#286344]/25 bg-white px-3 text-sm outline-none focus:border-[#286344]"
              />
              <Button type="submit" disabled={checkingPin}>
                {tr('action.checkPin')}
              </Button>
            </form>
            {pinError && <p className="mt-2 text-xs font-medium text-red-700">{pinError}</p>}
            {serviceability && (
              <div
                className={`mt-3 rounded-xl p-3 text-xs leading-relaxed ${
                  serviceability.serviceable
                    ? 'bg-[#8DBF67]/25 text-[#20352B]'
                    : 'bg-[#F5C66B]/30 text-[#20352B]'
                }`}
              >
                {serviceability.serviceable
                  ? tr('serviceability.available', {
                      area: serviceability.serviceAreaName ?? '',
                      hub: serviceability.hubName ?? '',
                      cutoff: serviceability.cutoffLocal ?? '21:00',
                      nextDate: serviceability.nextEligibleDate ?? '',
                    })
                  : tr('serviceability.unavailable', { pin })}
              </div>
            )}
          </div>
        </section>

        {/* Categories */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#20352B]">{tr('storefront.categoriesTitle')}</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                selectedCategory === ''
                  ? 'bg-[#286344] text-white'
                  : 'border border-[#286344]/20 bg-white text-[#20352B] hover:bg-[#8DBF67]/15'
              }`}
            >
              All ({categories.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat.slug
                    ? 'bg-[#286344] text-white'
                    : 'border border-[#286344]/20 bg-white text-[#20352B] hover:bg-[#8DBF67]/15'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </section>

        {/* Products */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#20352B]">{tr('storefront.productsTitle')}</h2>

          {loadingCatalog ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-44 animate-pulse rounded-2xl bg-white p-5 shadow-xs" />
              ))}
            </div>
          ) : catalogError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {catalogError}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl border border-[#286344]/15 bg-white p-6 text-sm text-[#20352B]/70">
              {tr('storefront.empty')}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => {
                const variant = product.variants[0];
                return (
                  <article
                    key={product.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#286344]/12 bg-white p-5 shadow-xs transition hover:border-[#286344]/35"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-[#20352B]">{product.name}</h3>
                        {variant && (
                          <span className="shrink-0 rounded-full bg-[#F7FAF4] px-2.5 py-1 text-xs font-semibold text-[#286344]">
                            {tr('storefront.packUnit', {
                              packSize: variant.packSize,
                              unit: variant.unit,
                            })}
                          </span>
                        )}
                      </div>
                      {product.description && (
                        <p className="text-xs leading-relaxed text-[#20352B]/75">
                          {product.description}
                        </p>
                      )}
                      {variant && (
                        <div className="text-[11px] font-mono text-[#20352B]/55">
                          SKU: {variant.sku}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#286344]/10 pt-3">
                      <div>
                        <div className="text-base font-bold text-[#286344]">
                          {variant?.pricePaise
                            ? formatInrPaise(variant.pricePaise, locale)
                            : '—'}
                        </div>
                        <div className="text-[11px] text-[#20352B]/60">{tr('storefront.perPack')}</div>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" className="min-h-[38px] px-3 py-1 text-xs" disabled>
                          {tr('action.buyOnce')}
                        </Button>
                        <Button className="min-h-[38px] px-3 py-1 text-xs" disabled>
                          {tr('action.subscribe')}
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Customer OTP Login Modal */}
      {showOtpModal && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#286344]">{tr('auth.customerTitle')}</h2>
              <button
                type="button"
                onClick={() => setShowOtpModal(false)}
                className="rounded-lg px-2 py-1 text-sm text-[#20352B]/60 hover:bg-[#F7FAF4]"
              >
                ✕
              </button>
            </div>

            {!challengeId ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <label className="block space-y-1 text-xs font-semibold">
                  <span>{tr('auth.phoneLabel')}</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#286344]/25 px-3 text-sm"
                    required
                  />
                </label>
                {authError && <p className="text-xs text-red-700">{authError}</p>}
                <Button type="submit" disabled={authBusy} className="w-full">
                  {tr('auth.otpSend')}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {mockHint && (
                  <div className="rounded-xl bg-[#F5C66B]/30 p-3 text-xs font-medium">
                    {tr('auth.otpHint', { code: mockHint })}
                  </div>
                )}
                <label className="block space-y-1 text-xs font-semibold">
                  <span>OTP</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#286344]/25 px-3 text-sm tracking-widest"
                    required
                  />
                </label>
                {authError && <p className="text-xs text-red-700">{authError}</p>}
                <Button type="submit" disabled={authBusy} className="w-full">
                  {tr('auth.otpVerify')}
                </Button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
