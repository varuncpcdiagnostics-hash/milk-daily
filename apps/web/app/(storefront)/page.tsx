'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AuthUser, CategoryDto, ProductDto, ServiceabilityResponse } from '@milk/contracts';
import { computeLineTotalPaise } from '@milk/domain';
import { formatInrPaise, t } from '@milk/i18n';
import { BrandMark, Button, LanguageSwitcher, StatusChip, useAppLocale } from '@/components/ui';
import { HeroDairyArtwork, ProductArtwork } from '@/components/ProductArtwork';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Home,
  LayoutGrid,
  MapPin,
  Search,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Sparkles,
  UserCheck,
} from 'lucide-react';

const PILOT_PINS = [
  { pin: '600024', label: 'Kodambakkam' },
  { pin: '600017', label: 'T. Nagar' },
  { pin: '600042', label: 'Velachery' },
];

export default function StorefrontHomePage() {
  const { locale, setLocale, tr } = useAppLocale();

  const [pin, setPin] = useState('600024');
  const [serviceability, setServiceability] = useState<ServiceabilityResponse | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Plan preview modal
  const [previewProduct, setPreviewProduct] = useState<ProductDto | null>(null);
  const [planFrequency, setPlanFrequency] = useState<'DAILY' | 'ALTERNATE'>('DAILY');
  const [packsPerDay, setPacksPerDay] = useState(1);

  // Customer OTP login modal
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

    // Pre-populate default pilot PIN serviceability on first load
    fetch('/api/v1/serviceability?pin=600024')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data) setServiceability(json.data);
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

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description?.toLowerCase().includes(q) ?? false) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
    );
  }, [products, searchQuery]);

  async function runPinCheck(targetPin: string) {
    setPin(targetPin);
    setPinError(null);
    setCheckingPin(true);
    try {
      const res = await fetch(`/api/v1/serviceability?pin=${encodeURIComponent(targetPin.trim())}`);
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

  async function handleCheckPin(e: React.FormEvent) {
    e.preventDefault();
    await runPinCheck(pin);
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

  const previewEstimate = useMemo(() => {
    const variant = previewProduct?.variants[0];
    if (!variant?.pricePaise) return null;
    const deliveryDays = planFrequency === 'DAILY' ? 30 : 15;
    const totalPacks = deliveryDays * packsPerDay;
    return {
      totalPacks,
      ...computeLineTotalPaise({
        unitPricePaise: BigInt(variant.pricePaise),
        quantity: totalPacks,
        taxRateBps: variant.taxRateBps ?? 0,
      }),
    };
  }, [previewProduct, planFrequency, packsPerDay]);

  return (
    <div className="min-h-screen bg-[#F7FAF4] pb-20 text-[#20352B] md:pb-8">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#286344]/10 bg-white/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-[#286344]">
                  {tr('brand.name')}
                </span>
                <span className="hidden rounded-full bg-[#F5C66B]/35 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#20352B] sm:inline-flex">
                  Chennai Pilot
                </span>
              </div>
              <div className="text-xs text-[#20352B]/65">{tr('brand.tagline')}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <LanguageSwitcher locale={locale} onChange={setLocale} />
            <Link
              href="/admin"
              className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-[#286344]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#286344] transition hover:border-[#286344]/40 hover:bg-[#F7FAF4] sm:inline-flex"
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
              <Button onClick={() => setShowOtpModal(true)} className="min-h-[40px] px-4">
                <Smartphone className="h-4 w-4" />
                {tr('action.login')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 pt-6 sm:pt-8">
        {/* Hero + Serviceability */}
        <section className="relative overflow-hidden rounded-3xl border border-[#286344]/12 bg-white p-6 shadow-sm sm:p-8 lg:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip label={tr('storefront.coldChain')} tone="green" />
                <StatusChip label={tr('storefront.cutoffBadge')} tone="amber" />
                <StatusChip label={tr('storefront.morningSlot')} tone="neutral" />
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-[#20352B] sm:text-4xl">
                {tr('storefront.heroTitle')}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#20352B]/75 sm:text-base">
                {tr('storefront.heroSubtitle')}
              </p>

              {/* Serviceability Check Card */}
              <div className="rounded-2xl border border-[#286344]/12 bg-[#F7FAF4] p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[#286344]">
                    <MapPin className="h-4 w-4" />
                    {tr('serviceability.title')}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-[#20352B]/60">{tr('storefront.quickPins')}</span>
                    {PILOT_PINS.map((p) => (
                      <button
                        key={p.pin}
                        type="button"
                        onClick={() => runPinCheck(p.pin)}
                        className={`cursor-pointer rounded-full px-2.5 py-0.5 font-semibold transition ${
                          pin === p.pin
                            ? 'bg-[#286344] text-white'
                            : 'bg-white text-[#286344] ring-1 ring-[#286344]/20 hover:bg-[#8DBF67]/20'
                        }`}
                      >
                        {p.pin} · {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleCheckPin} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder={tr('serviceability.placeholder')}
                    aria-label={tr('serviceability.title')}
                    className="min-h-[46px] flex-1 rounded-xl border border-[#286344]/20 bg-white px-3.5 text-sm font-medium outline-none transition focus:border-[#286344] focus:ring-2 focus:ring-[#286344]/15"
                  />
                  <Button type="submit" disabled={checkingPin} className="min-h-[46px] px-6">
                    {tr('action.checkPin')}
                  </Button>
                </form>

                {pinError && <p className="mt-2.5 text-xs font-semibold text-red-700">{pinError}</p>}
                {serviceability && (
                  <div
                    className={`mt-3 flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed ${
                      serviceability.serviceable
                        ? 'border-[#8DBF67]/50 bg-[#8DBF67]/18 text-[#20352B]'
                        : 'border-[#F5C66B]/60 bg-[#F5C66B]/25 text-[#20352B]'
                    }`}
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#286344]" />
                    <span>
                      {serviceability.serviceable
                        ? tr('serviceability.available', {
                            area: serviceability.serviceAreaName ?? '',
                            hub: serviceability.hubName ?? '',
                            cutoff: serviceability.cutoffLocal ?? '21:00',
                            nextDate: serviceability.nextEligibleDate ?? '',
                          })
                        : tr('serviceability.unavailable', { pin })}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#20352B]/60">{tr('serviceability.notice')}</p>
            </div>

            <div className="flex flex-col items-center justify-center gap-4 lg:col-span-5">
              <HeroDairyArtwork />
              <div className="grid w-full max-w-[340px] grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-2.5">
                  <Snowflake className="mx-auto h-4 w-4 text-[#286344]" />
                  <div className="mt-1 text-[11px] font-bold">4°C</div>
                  <div className="text-[10px] text-[#20352B]/65">Chilled</div>
                </div>
                <div className="rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-2.5">
                  <Clock className="mx-auto h-4 w-4 text-[#286344]" />
                  <div className="mt-1 text-[11px] font-bold">21:00</div>
                  <div className="text-[10px] text-[#20352B]/65">IST Cutoff</div>
                </div>
                <div className="rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-2.5">
                  <CalendarDays className="mx-auto h-4 w-4 text-[#286344]" />
                  <div className="mt-1 text-[11px] font-bold">30 Days</div>
                  <div className="text-[10px] text-[#20352B]/65">Flexible</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Catalogue Header + Search + Category Pills */}
        <section id="catalogue" className="space-y-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[#20352B]">
                {tr('storefront.categoriesTitle')}
              </h2>
              <p className="text-xs text-[#20352B]/65">{tr('storefront.productsTitle')}</p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#20352B]/45" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search milk, curd, ghee, SKU..."
                aria-label="Search products"
                className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 bg-white pr-3.5 pl-10 text-sm outline-none transition focus:border-[#286344]"
              />
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`min-h-[40px] shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                selectedCategory === ''
                  ? 'bg-[#286344] text-white shadow-xs'
                  : 'border border-[#286344]/15 bg-white text-[#20352B] hover:border-[#286344]/35 hover:bg-[#8DBF67]/15'
              }`}
            >
              All ({categories.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`min-h-[40px] shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat.slug
                    ? 'bg-[#286344] text-white shadow-xs'
                    : 'border border-[#286344]/15 bg-white text-[#20352B] hover:border-[#286344]/35 hover:bg-[#8DBF67]/15'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Products Grid */}
          {loadingCatalog ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} className="h-80 animate-pulse rounded-3xl bg-white p-5 shadow-2xs" />
              ))}
            </div>
          ) : catalogError ? (
            <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
              <span>{catalogError}</span>
              <Button variant="outline" onClick={() => setSelectedCategory(selectedCategory)}>
                {tr('action.retry')}
              </Button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl border border-[#286344]/12 bg-white p-10 text-center text-sm text-[#20352B]/70">
              {tr('storefront.empty')}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const variant = product.variants[0];
                return (
                  <article
                    key={product.id}
                    className="group flex flex-col justify-between rounded-3xl border border-[#286344]/12 bg-white p-4 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#286344]/35 hover:shadow-md"
                  >
                    <div className="space-y-3">
                      <ProductArtwork slug={product.slug} />

                      <div className="flex items-start justify-between gap-2 pt-1">
                        <h3 className="text-base font-bold leading-snug text-[#20352B]">
                          {product.name}
                        </h3>
                        {variant && (
                          <span className="shrink-0 rounded-full bg-[#F7FAF4] px-2.5 py-1 text-xs font-bold text-[#286344] ring-1 ring-[#286344]/15">
                            {tr('storefront.packUnit', {
                              packSize: variant.packSize,
                              unit: variant.unit,
                            })}
                          </span>
                        )}
                      </div>

                      {product.description && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-[#20352B]/70">
                          {product.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {product.dietaryTags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-[#EEF5EE] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#286344]"
                          >
                            {tag}
                          </span>
                        ))}
                        {variant && (
                          <span className="ml-auto font-mono text-[10px] text-[#20352B]/45">
                            {variant.sku}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#286344]/10 pt-3.5">
                      <div>
                        <div className="tabular-nums text-lg font-extrabold text-[#286344]">
                          {variant?.pricePaise
                            ? formatInrPaise(variant.pricePaise, locale)
                            : '—'}
                        </div>
                        <div className="text-[11px] text-[#20352B]/55">{tr('storefront.perPack')}</div>
                      </div>
                      <Button
                        variant="secondary"
                        className="min-h-[40px] px-3.5 py-1.5 text-xs"
                        onClick={() => {
                          setPreviewProduct(product);
                          setPacksPerDay(1);
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {tr('storefront.planPreview')}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="rounded-3xl border border-[#286344]/10 bg-white px-6 py-5 text-xs text-[#20352B]/70">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <strong className="text-[#286344]">{tr('brand.name')}</strong> — {tr('serviceability.notice')}
            </div>
            <div className="flex items-center gap-4">
              <span>Locales: en-IN · ta-IN · ml-IN</span>
              <Link href="/admin/login" className="font-semibold text-[#286344] hover:underline">
                {tr('nav.admin')}
              </Link>
            </div>
          </div>
        </footer>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-20 flex items-center justify-around border-t border-[#286344]/15 bg-white/95 py-1.5 backdrop-blur md:hidden"
      >
        <a
          href="#"
          className="flex min-h-[44px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#286344]"
        >
          <Home className="h-4 w-4" />
          <span>{tr('nav.home')}</span>
        </a>
        <a
          href="#catalogue"
          className="flex min-h-[44px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#20352B]/75"
        >
          <LayoutGrid className="h-4 w-4" />
          <span>{tr('nav.catalogue')}</span>
        </a>
        <Link
          href="/admin"
          className="flex min-h-[44px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#20352B]/75"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Admin</span>
        </Link>
        <button
          type="button"
          onClick={() => setShowOtpModal(true)}
          className="flex min-h-[44px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#20352B]/75"
        >
          <Smartphone className="h-4 w-4" />
          <span>{authUser ? tr('nav.profile') : tr('action.login')}</span>
        </button>
      </nav>

      {/* 30-Day Subscription Plan Preview Modal */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-5 rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#286344]">
                  {tr('storefront.planModalTitle')}
                </div>
                <h2 className="mt-1 text-lg font-bold text-[#20352B]">{previewProduct.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="min-h-[36px] min-w-[36px] rounded-xl text-sm text-[#20352B]/60 hover:bg-[#F7FAF4]"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['DAILY', 'ALTERNATE'] as const).map((freq) => (
                <button
                  key={freq}
                  type="button"
                  onClick={() => setPlanFrequency(freq)}
                  className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    planFrequency === freq
                      ? 'border-[#286344] bg-[#286344] text-white'
                      : 'border-[#286344]/20 bg-[#F7FAF4] text-[#20352B]'
                  }`}
                >
                  {freq === 'DAILY'
                    ? tr('storefront.frequencyDaily')
                    : tr('storefront.frequencyAlternate')}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-[#F7FAF4] px-4 py-3">
              <span className="text-xs font-semibold text-[#20352B]">Packs per delivery</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPacksPerDay((n) => Math.max(1, n - 1))}
                  className="h-9 w-9 cursor-pointer rounded-xl border border-[#286344]/25 bg-white font-bold text-[#286344]"
                >
                  -
                </button>
                <span className="tabular-nums w-6 text-center text-sm font-bold">{packsPerDay}</span>
                <button
                  type="button"
                  onClick={() => setPacksPerDay((n) => Math.min(10, n + 1))}
                  className="h-9 w-9 cursor-pointer rounded-xl border border-[#286344]/25 bg-white font-bold text-[#286344]"
                >
                  +
                </button>
              </div>
            </div>

            {previewEstimate && (
              <div className="space-y-2 rounded-2xl border border-[#8DBF67]/45 bg-[#EEF5EE] p-4">
                <div className="flex justify-between text-xs text-[#20352B]/75">
                  <span>Planned packs (30 days)</span>
                  <span className="tabular-nums font-bold">{previewEstimate.totalPacks}</span>
                </div>
                <div className="flex justify-between text-xs text-[#20352B]/75">
                  <span>Estimated tax</span>
                  <span className="tabular-nums font-semibold">
                    {formatInrPaise(previewEstimate.taxPaise, locale)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#286344]/15 pt-2 text-sm font-extrabold text-[#286344]">
                  <span>Estimated total</span>
                  <span className="tabular-nums">
                    {formatInrPaise(previewEstimate.totalPaise, locale)}
                  </span>
                </div>
              </div>
            )}

            <p className="text-xs text-[#20352B]/65">{tr('storefront.phase2CheckoutNote')}</p>

            <Button onClick={() => setPreviewProduct(null)} className="w-full">
              Close preview
            </Button>
          </div>
        </div>
      )}

      {/* Customer OTP Login Modal */}
      {showOtpModal && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#286344]">{tr('auth.customerTitle')}</h2>
              <button
                type="button"
                onClick={() => setShowOtpModal(false)}
                className="min-h-[36px] min-w-[36px] rounded-xl text-sm text-[#20352B]/60 hover:bg-[#F7FAF4]"
              >
                ✕
              </button>
            </div>

            {!challengeId ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <label className="block space-y-1.5 text-xs font-semibold">
                  <span>{tr('auth.phoneLabel')}</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[#286344]/25 px-3.5 text-sm outline-none focus:border-[#286344]"
                    required
                  />
                </label>
                {authError && <p className="text-xs font-medium text-red-700">{authError}</p>}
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
                <label className="block space-y-1.5 text-xs font-semibold">
                  <span>OTP</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[#286344]/25 px-3.5 text-sm tracking-widest outline-none focus:border-[#286344]"
                    required
                  />
                </label>
                {authError && <p className="text-xs font-medium text-red-700">{authError}</p>}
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
