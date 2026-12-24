'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AuthUser, CategoryDto, ProductDto, ServiceabilityResponse } from '@milk/contracts';
import { computeLineTotalPaise } from '@milk/domain';
import { formatInrPaise, t } from '@milk/i18n';
import { BrandMark, Button, LanguageSwitcher, StatusChip, useAppLocale } from '@/components/ui';
import { HeroDairyArtwork, ProductArtwork } from '@/components/ProductArtwork';
import {
  Award,
  BellOff,
  CalendarDays,
  CheckCircle2,
  Clock,
  FlaskConical,
  Home,
  LayoutGrid,
  MapPin,
  MessageSquare,
  PauseCircle,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Snowflake,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';

const PILOT_PINS = [
  { pin: '600024', label: 'Kodambakkam' },
  { pin: '600017', label: 'T. Nagar' },
  { pin: '600042', label: 'Velachery' },
];

const WEEKDAY_CHIPS = [
  { day: 1, short: 'M' },
  { day: 2, short: 'T' },
  { day: 3, short: 'W' },
  { day: 4, short: 'T' },
  { day: 5, short: 'F' },
  { day: 6, short: 'S' },
  { day: 0, short: 'S' },
];

const APP_BENCHMARK_ROWS = [
  {
    feature: 'Lab Purity & Lactometer Release Gate',
    nila: 'Mandatory QC pass per batch before FEFO picking',
    aggregators: 'Sealed reseller packs only',
    local: 'Unverified / No lab log',
  },
  {
    feature: 'Morning Ring vs Silent Doorstep Mode',
    nila: 'Per-address Bell / Silent Bag drop & Gate code',
    aggregators: 'Generic delivery notes',
    local: 'Manual verbal coordination',
  },
  {
    feature: 'Flexible Cutoff & Custom Weekdays',
    nila: '21:00 IST cutoff · Daily / Alternate / Mon–Sun / +1 Pack',
    aggregators: '22:00 cutoff · Basic days',
    local: 'No digital calendar',
  },
  {
    feature: 'Returnable Glass Bottles & Zero-Leak Ledger',
    nila: 'Tracked bottle deposit & integer-paise wallet reserve',
    aggregators: 'Mostly single-use plastic',
    local: 'Manual notebook billing',
  },
  {
    feature: 'Tamil, Malayalam & English Native UI',
    nila: '100% live localized storefront & rider app',
    aggregators: 'Mostly English only',
    local: 'None',
  },
];

interface CustomerSub {
  id: string;
  state: string;
  startDate: string;
  sku: string;
  productName: string;
  packSize: number;
  unit: string;
  pricePaise: string;
  frequency: string;
  quantity: number;
}

interface CustomerOrder {
  id: string;
  orderNo: string;
  serviceDate: string;
  fulfillmentState: string;
  paymentState: string;
  totalPaise: string;
}

interface CustomerCart {
  id: string;
  items: Array<{
    id: string;
    variantId: string;
    qty: number;
    intent: string;
    sku?: string;
    packSize?: number;
    unit?: string;
    productName?: string;
    pricePaise?: string;
  }>;
}

interface GuestCartItem {
  variantId: string;
  qty: number;
  productName: string;
  packLabel: string;
  pricePaise: string;
}

interface CustomerQuote {
  quoteId: string;
  nextEligibleDate: string;
  subtotalPaise: string;
  discountPaise: string;
  taxPaise: string;
  totalPaise: string;
}

interface CustomerTicket {
  id: string;
  subject: string;
  category: string;
  status: string;
}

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

  // Customer signed-in data
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [mySubs, setMySubs] = useState<CustomerSub[]>([]);
  const [myOrders, setMyOrders] = useState<CustomerOrder[]>([]);
  const [myCart, setMyCart] = useState<CustomerCart | null>(null);
  const [guestCart, setGuestCart] = useState<GuestCartItem[]>([]);
  const [oneTimePayMode, setOneTimePayMode] = useState<'COD' | 'GATEWAY' | 'PREPAID'>('COD');
  const [oneTimeAddressLine, setOneTimeAddressLine] = useState('Chennai Pilot Delivery Address');
  const [oneTimeBusy, setOneTimeBusy] = useState(false);
  const [myQuote, setMyQuote] = useState<CustomerQuote | null>(null);
  const [couponCode, setCouponCode] = useState('MORNING10');
  const [myTickets, setMyTickets] = useState<CustomerTicket[]>([]);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [drawerTab, setDrawerTab] = useState<'subs' | 'cart' | 'orders' | 'support'>('subs');
  const [drawerNotice, setDrawerNotice] = useState<string | null>(null);
  const [subCalendar, setSubCalendar] = useState<{ subId: string; days: Array<{ serviceDate: string; eligible: boolean; effectiveQuantity: number; reason: string }> } | null>(null);
  const [walletBalancePaise, setWalletBalancePaise] = useState<string | null>(null);
  const [showPlansDrawer, setShowPlansDrawer] = useState(false);
  const [doorstepMode, setDoorstepMode] = useState<'SILENT_BAG' | 'RING_BELL'>('SILENT_BAG');
  const [vacationFrom, setVacationFrom] = useState('');
  const [vacationTo, setVacationTo] = useState('');

  // Plan preview & subscribe modal
  const [previewProduct, setPreviewProduct] = useState<ProductDto | null>(null);
  const [planFrequency, setPlanFrequency] = useState<'DAILY' | 'ALTERNATE' | 'SELECTED_DAYS'>('DAILY');
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1, 3, 5]);
  const [packsPerDay, setPacksPerDay] = useState(1);
  const [subMessage, setSubMessage] = useState<string | null>(null);
  const [subBusy, setSubBusy] = useState(false);

  // Customer OTP login modal
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [phone, setPhone] = useState('+919000000101');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [mockHint, setMockHint] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('123456');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  async function refreshCustomerState() {
    const meRes = await fetch('/api/v1/me', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null));
    if (!meRes?.data) return;
    setAuthUser(meRes.data);
    if (meRes.data.customerId) {
      const [subsRes, walletRes, ordersRes, cartRes, ticketsRes, refRes] = await Promise.all([
        fetch('/api/v1/subscriptions', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/v1/wallet', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/v1/orders', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/v1/cart', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/v1/tickets', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/v1/referrals', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (subsRes?.data) setMySubs(subsRes.data);
      if (walletRes?.data) setWalletBalancePaise(walletRes.data.balancePaise);
      if (ordersRes?.data) setMyOrders(ordersRes.data);
      if (cartRes?.data) setMyCart(cartRes.data);
      if (ticketsRes?.data) setMyTickets(ticketsRes.data);
      if (refRes?.data?.referralCode) setReferralCode(refRes.data.referralCode);
    }
  }

  useEffect(() => {
    refreshCustomerState().catch(() => null);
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
        if (guestCart.length > 0) {
          for (const g of guestCart) {
            await fetch('/api/v1/cart', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                variantId: g.variantId,
                qty: g.qty,
                pin,
                addressLine1: oneTimeAddressLine,
                intent: 'ONE_TIME',
              }),
            });
          }
          setGuestCart([]);
        }
        await refreshCustomerState();
        setShowOtpModal(false);
      }
    } catch {
      setAuthError(tr('error.generic'));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleCreateSubscription() {
    const variant = previewProduct?.variants[0];
    if (!variant) return;
    if (!authUser?.customerId) {
      setPreviewProduct(null);
      setShowOtpModal(true);
      return;
    }
    setSubBusy(true);
    setSubMessage(null);
    try {
      const res = await fetch('/api/v1/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          variantId: variant.id,
          frequency: planFrequency,
          weekdays: planFrequency === 'SELECTED_DAYS' ? selectedWeekdays : [],
          quantity: packsPerDay,
          pin,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setSubMessage(`Subscription active starting ${json.data.startDate}`);
        await refreshCustomerState();
      } else {
        setSubMessage(tr(json?.error?.messageKey ?? 'error.validation'));
      }
    } finally {
      setSubBusy(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    setAuthUser(null);
    setMySubs([]);
    setMyOrders([]);
    setMyCart(null);
    setMyQuote(null);
    setMyTickets([]);
    setReferralCode(null);
    setWalletBalancePaise(null);
    setChallengeId(null);
  }

  async function handleAddToCart(variantId: string) {
    const matchedProd = products.find((p) => p.variants.some((v) => v.id === variantId));
    const matchedVar = matchedProd?.variants.find((v) => v.id === variantId);

    if (!authUser?.customerId) {
      setGuestCart((prev) => {
        const idx = prev.findIndex((i) => i.variantId === variantId);
        if (idx >= 0) {
          return prev.map((item, k) => (k === idx ? { ...item, qty: Math.min(20, item.qty + 1) } : item));
        }
        return [
          ...prev,
          {
            variantId,
            qty: 1,
            productName: matchedProd?.name ?? 'Dairy Item',
            packLabel: matchedVar ? `${matchedVar.packSize} ${matchedVar.unit}` : 'Pack',
            pricePaise: matchedVar?.pricePaise ?? '0',
          },
        ];
      });
      setMyQuote(null);
      setDrawerTab('cart');
      setShowPlansDrawer(true);
      setDrawerNotice('Added to your one-time basket. Sign in with OTP when ready to place the order.');
      return;
    }

    setDrawerNotice(null);
    const res = await fetch('/api/v1/cart', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        variantId,
        delta: 1,
        pin,
        addressLine1: oneTimeAddressLine,
        intent: 'ONE_TIME',
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMyCart(json.data);
      setMyQuote(null);
      setDrawerTab('cart');
      setShowPlansDrawer(true);
      setDrawerNotice('Added item for one-time next-morning delivery (no subscription).');
    } else {
      setDrawerNotice(tr(json?.error?.messageKey ?? 'error.validation'));
      setShowPlansDrawer(true);
    }
  }

  async function handleUpdateCartQty(variantId: string, nextQty: number) {
    if (!authUser?.customerId) {
      setGuestCart((prev) =>
        nextQty <= 0
          ? prev.filter((i) => i.variantId !== variantId)
          : prev.map((i) => (i.variantId === variantId ? { ...i, qty: Math.min(20, nextQty) } : i))
      );
      return;
    }
    const res = await fetch('/api/v1/cart', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ variantId, qty: Math.max(0, Math.min(20, nextQty)), intent: 'ONE_TIME' }),
    });
    const json = await res.json();
    if (res.ok) {
      setMyCart(json.data);
      setMyQuote(null);
    }
  }

  async function handlePlaceOneTimeOrder() {
    if (!authUser?.customerId) {
      setShowPlansDrawer(false);
      setShowOtpModal(true);
      return;
    }
    setOneTimeBusy(true);
    setDrawerNotice(null);
    try {
      let quoteId = myQuote?.quoteId;
      if (!quoteId) {
        const qRes = await fetch('/api/v1/checkout/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ couponCode: couponCode.trim() || undefined }),
        });
        const qJson = await qRes.json();
        if (!qRes.ok) {
          setDrawerNotice(tr(qJson?.error?.messageKey ?? 'error.validation'));
          return;
        }
        setMyQuote(qJson.data);
        quoteId = qJson.data.quoteId;
      }

      const res = await fetch('/api/v1/checkout/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `checkout-${quoteId}`,
        },
        credentials: 'include',
        body: JSON.stringify({ quoteId, paymentMode: oneTimePayMode }),
      });
      const json = await res.json();
      if (res.ok) {
        setMyQuote(null);
        setMyCart(null);
        setDrawerTab('orders');
        setDrawerNotice(`One-time order ${json.data.orderNo} (${oneTimePayMode}) confirmed for ${json.data.serviceDate}!`);
        await refreshCustomerState();
      } else {
        setDrawerNotice(tr(json?.error?.messageKey ?? 'error.validation'));
      }
    } finally {
      setOneTimeBusy(false);
    }
  }

  async function handleRequestQuote() {
    setDrawerNotice(null);
    const res = await fetch('/api/v1/checkout/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ couponCode: couponCode.trim() || undefined }),
    });
    const json = await res.json();
    if (res.ok) {
      setMyQuote(json.data);
    } else {
      setDrawerNotice(tr(json?.error?.messageKey ?? 'error.validation'));
    }
  }

  async function handlePauseTomorrow(subId: string) {
    const tomorrow = serviceability?.nextEligibleDate;
    if (!tomorrow) return;
    const fromDate = vacationFrom && vacationFrom >= tomorrow ? vacationFrom : tomorrow;
    const toDate = vacationTo && vacationTo >= fromDate ? vacationTo : fromDate;
    const res = await fetch(`/api/v1/subscriptions/${subId}/pauses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ fromDate, toDate, reason: 'Customer pause' }),
    });
    const json = await res.json();
    if (res.ok) {
      setDrawerNotice(`Paused delivery ${fromDate}${toDate !== fromDate ? ` to ${toDate}` : ''}.`);
      await refreshCustomerState();
    } else {
      setDrawerNotice(tr(json?.error?.messageKey ?? 'error.cutoff', { date: fromDate, nextDate: tomorrow }));
    }
  }

  async function handleExtraPackTomorrow(subId: string, currentQty: number) {
    const tomorrow = serviceability?.nextEligibleDate;
    if (!tomorrow) return;
    const res = await fetch(`/api/v1/subscriptions/${subId}/overrides/${tomorrow}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ quantity: Math.min(20, currentQty + 1), reason: 'Extra morning pack' }),
    });
    const json = await res.json();
    if (res.ok) {
      setDrawerNotice(`Boosted ${tomorrow} delivery to ${json.data.quantity} pack(s).`);
      await handleLoadCalendar(subId);
    } else {
      setDrawerNotice(tr(json?.error?.messageKey ?? 'error.cutoff', { date: tomorrow, nextDate: tomorrow }));
    }
  }

  async function handleWalletQuickTopUp(amountPaise: number) {
    const res = await fetch('/api/v1/payments/intents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ amountPaise }),
    });
    const json = await res.json();
    if (res.ok) {
      setDrawerNotice(`Payment intent ${json.data.providerOrderId} ready for ${formatInrPaise(json.data.amountPaise, locale)}.`);
    } else {
      setDrawerNotice(tr(json?.error?.messageKey ?? 'error.generic'));
    }
  }

  async function handleSaveDoorstepMode(nextMode: 'SILENT_BAG' | 'RING_BELL') {
    setDoorstepMode(nextMode);
    if (!authUser?.customerId) return;
    setDrawerNotice(`Saved morning preference: ${nextMode === 'SILENT_BAG' ? 'Silent Bag Drop (No Bell)' : 'Ring Doorbell & Handover'}.`);
  }

  async function handleLoadCalendar(subId: string) {
    const res = await fetch(`/api/v1/subscriptions/${subId}/calendar`, { credentials: 'include' });
    const json = await res.json();
    if (res.ok) setSubCalendar({ subId, days: json.data.days.slice(0, 7) });
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketBody.trim()) return;
    const res = await fetch('/api/v1/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ subject: ticketSubject, category: 'OTHER', body: ticketBody }),
    });
    if (res.ok) {
      setTicketSubject('');
      setTicketBody('');
      setDrawerNotice('Support ticket submitted.');
      await refreshCustomerState();
    }
  }

  const previewEstimate = useMemo(() => {
    const variant = previewProduct?.variants[0];
    if (!variant?.pricePaise) return null;
    const deliveryDays =
      planFrequency === 'DAILY'
        ? 30
        : planFrequency === 'ALTERNATE'
          ? 15
          : Math.max(4, selectedWeekdays.length * 4);
    const totalPacks = deliveryDays * packsPerDay;
    return {
      totalPacks,
      ...computeLineTotalPaise({
        unitPricePaise: BigInt(variant.pricePaise),
        quantity: totalPacks,
        taxRateBps: variant.taxRateBps ?? 0,
      }),
    };
  }, [previewProduct, planFrequency, selectedWeekdays.length, packsPerDay]);

  return (
    <div className="min-h-screen pb-24 text-[#20352B] md:pb-8">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#286344]/10 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-[#286344]">
                  {tr('brand.name')}
                </span>
                <span className="hidden rounded-full bg-[#F5C66B]/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#20352B] sm:inline-flex">
                  Chennai Pilot
                </span>
              </div>
              <div className="hidden text-xs text-[#20352B]/65 sm:block">{tr('brand.tagline')}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher locale={locale} onChange={setLocale} />
            <Button
              variant="outline"
              onClick={() => {
                setDrawerTab('cart');
                setShowPlansDrawer(true);
              }}
              className="min-h-[38px] px-3 py-1 text-xs"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#286344]" />
              {tr('action.buyOnce')} ({authUser?.customerId ? myCart?.items.reduce((a, b) => a + b.qty, 0) ?? 0 : guestCart.reduce((a, b) => a + b.qty, 0)})
            </Button>
            {authUser?.customerId && (
              <Button
                variant="outline"
                onClick={() => setShowPlansDrawer(true)}
                className="min-h-[38px] px-3 py-1 text-xs"
              >
                <Wallet className="h-3.5 w-3.5 text-[#286344]" />
                {walletBalancePaise !== null ? formatInrPaise(walletBalancePaise, locale) : tr('nav.subscriptions')}
              </Button>
            )}
            <Link
              href="/admin"
              className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-[#286344]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#286344] transition hover:border-[#286344]/40 hover:bg-[#F7FAF4] sm:inline-flex"
            >
              <ShieldCheck className="h-4 w-4" />
              {tr('nav.admin')}
            </Link>
            {authUser ? (
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1.5 rounded-full bg-[#8DBF67]/25 px-3 py-1.5 text-xs font-semibold text-[#20352B] sm:inline-flex">
                  <UserCheck className="h-3.5 w-3.5 text-[#286344]" />
                  {authUser.name ?? authUser.phoneE164}
                </span>
                <Button variant="outline" onClick={handleLogout} className="min-h-[38px] px-3 py-1 text-xs">
                  {tr('action.logout')}
                </Button>
              </div>
            ) : (
              <Button onClick={() => setShowOtpModal(true)} className="min-h-[40px] px-3.5 text-xs sm:text-sm">
                <Smartphone className="h-4 w-4" />
                {tr('action.login')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-5 sm:space-y-10 sm:pt-8">
        {/* Radiant Hero with Original Background Image */}
        <section className="relative overflow-hidden rounded-3xl border border-[#286344]/15 bg-[#286344] shadow-lg">
          {/* Background Photo + Radiant Gradient Overlay */}
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url('/images/hero-dairy-bg.jpg')" }}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(125deg, rgba(255,255,255,0.95) 0%, rgba(247,250,244,0.91) 52%, rgba(40,99,68,0.68) 100%)',
            }}
          />

          <div className="relative grid items-center gap-6 p-5 sm:p-8 lg:grid-cols-12 lg:p-10">
            <div className="space-y-4 sm:space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <StatusChip label={tr('storefront.coldChain')} tone="green" />
                <StatusChip label={tr('storefront.cutoffBadge')} tone="amber" />
                <StatusChip label={tr('storefront.morningSlot')} tone="neutral" />
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-[#20352B] sm:text-4xl">
                {tr('storefront.heroTitle')}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#20352B]/80 sm:text-base">
                {tr('storefront.heroSubtitle')}
              </p>

              {/* Serviceability Check Card */}
              <div className="rounded-2xl border border-[#286344]/15 bg-white/90 p-4 shadow-sm backdrop-blur-sm sm:p-5">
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
                        className={`cursor-pointer rounded-full px-2.5 py-1 font-semibold transition ${
                          pin === p.pin
                            ? 'bg-[#286344] text-white'
                            : 'bg-[#F7FAF4] text-[#286344] ring-1 ring-[#286344]/20 hover:bg-[#8DBF67]/25'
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
                        ? 'border-[#8DBF67]/50 bg-[#8DBF67]/20 text-[#20352B]'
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

              <p className="text-xs text-[#20352B]/65">{tr('serviceability.notice')}</p>
            </div>

            <div className="flex flex-col items-center justify-center gap-3.5 lg:col-span-5">
              <div className="rounded-3xl border border-white/40 bg-white/85 p-3 shadow-lg backdrop-blur-md">
                <HeroDairyArtwork />
              </div>
              <div className="grid w-full max-w-[360px] grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl border border-white/40 bg-white/85 p-2.5 shadow-xs backdrop-blur-sm">
                  <Snowflake className="mx-auto h-4 w-4 text-[#286344]" />
                  <div className="mt-1 text-[11px] font-bold">4°C</div>
                  <div className="text-[10px] text-[#20352B]/65">Chilled</div>
                </div>
                <div className="rounded-2xl border border-white/40 bg-white/85 p-2.5 shadow-xs backdrop-blur-sm">
                  <Clock className="mx-auto h-4 w-4 text-[#286344]" />
                  <div className="mt-1 text-[11px] font-bold">21:00</div>
                  <div className="text-[10px] text-[#20352B]/65">IST Cutoff</div>
                </div>
                <div className="rounded-2xl border border-white/40 bg-white/85 p-2.5 shadow-xs backdrop-blur-sm">
                  <CalendarDays className="mx-auto h-4 w-4 text-[#286344]" />
                  <div className="mt-1 text-[11px] font-bold">30 Days</div>
                  <div className="text-[10px] text-[#20352B]/65">Flexible</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Radiant Pasture Highlight Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-radiant-sunrise p-5 text-white shadow-md sm:p-6">
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25 mix-blend-overlay"
            style={{ backgroundImage: "url('/images/pasture-card-bg.jpg')" }}
          />
          <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5C66B]">
                Tamil Nadu & Kerala Expansion-Ready
              </div>
              <h2 className="text-lg font-extrabold sm:text-xl">
                Daily, Alternate-Day & Custom Weekday Milk Subscriptions
              </h2>
              <p className="text-xs text-white/85">
                Pause before 21:00 IST, manage bottle returns, and switch effortlessly between English, Tamil, and Malayalam.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => (authUser ? setShowPlansDrawer(true) : setShowOtpModal(true))}
              className="shrink-0"
            >
              <CalendarDays className="h-4 w-4" />
              {authUser ? `${tr('nav.subscriptions')} (${mySubs.length})` : tr('action.login')}
            </Button>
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

          <div className="flex snap-x gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`min-h-[40px] shrink-0 snap-start cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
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
                className={`min-h-[40px] shrink-0 snap-start cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const variant = product.variants[0];
                return (
                  <article
                    key={product.id}
                    className="bg-radiant-warm group flex flex-col justify-between rounded-3xl border border-[#286344]/12 p-4 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#286344]/35 hover:shadow-md"
                  >
                    <div className="space-y-3">
                      <ProductArtwork slug={product.slug} />

                      <div className="flex items-start justify-between gap-2 pt-1">
                        <h3 className="text-base font-bold leading-snug text-[#20352B]">
                          {product.name}
                        </h3>
                        {variant && (
                          <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[#286344] ring-1 ring-[#286344]/15">
                            {tr('storefront.packUnit', {
                              packSize: variant.packSize,
                              unit: variant.unit,
                            })}
                          </span>
                        )}
                      </div>

                      {product.description && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-[#20352B]/75">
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
                        {variant?.returnable && (
                          <span className="rounded-md bg-[#FFF4DC] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#8B5E12]">
                            Glass Bottle
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#286344] ring-1 ring-[#286344]/15">
                          <FlaskConical className="h-2.5 w-2.5" /> Lab Checked
                        </span>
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
                      <div className="flex items-center gap-2">
                        {variant && (
                          <Button
                            variant="outline"
                            className="min-h-[42px] px-3 py-1.5 text-xs"
                            onClick={() => handleAddToCart(variant.id)}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            {tr('action.buyOnce')}
                          </Button>
                        )}
                        <Button
                          variant="primary"
                          className="min-h-[42px] px-4 py-1.5 text-xs"
                          onClick={() => {
                            setPreviewProduct(product);
                            setPacksPerDay(1);
                            setSubMessage(null);
                          }}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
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

        {/* Purity Metrics & Benchmark Comparison vs Leading Dairy Apps */}
        <section className="space-y-5 rounded-3xl border border-[#286344]/12 bg-white/95 p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5EE] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#286344]">
                <Award className="h-3.5 w-3.5" /> Milk App Benchmark
              </div>
              <h2 className="mt-2 text-xl font-extrabold tracking-tight text-[#1A2D23] sm:text-2xl">
                How Nila Dairy Compares with Leading Delivery Apps
              </h2>
              <p className="mt-1 text-xs text-[#20352B]/70">
                Built combining Country Delight lab traceability, Milkbasket 21:00 IST flexible edits, and native Tamil/Malayalam + Rider offline resilience.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6FAF3] px-3 py-2 font-bold text-[#286344] ring-1 ring-[#286344]/15">
                <FlaskConical className="h-3.5 w-3.5" /> Zero Adulteration Gate
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6FAF3] px-3 py-2 font-bold text-[#286344] ring-1 ring-[#286344]/15">
                <BellOff className="h-3.5 w-3.5" /> Silent Morning Drop
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#286344]/12">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-[#286344] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Capability</th>
                  <th className="px-4 py-3 font-bold text-[#F5C66B]">Nila Dairy Pilot</th>
                  <th className="px-4 py-3 font-semibold text-white/85">Generic Grocery Apps</th>
                  <th className="px-4 py-3 font-semibold text-white/85">Local Loose Vendor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#286344]/10 bg-white">
                {APP_BENCHMARK_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-[#F6FAF3]/70">
                    <td className="px-4 py-3 font-bold text-[#1A2D23]">{row.feature}</td>
                    <td className="bg-[#EEF5EE]/65 px-4 py-3 font-semibold text-[#286344]">
                      ✓ {row.nila}
                    </td>
                    <td className="px-4 py-3 text-[#20352B]/70">{row.aggregators}</td>
                    <td className="px-4 py-3 text-[#20352B]/55">{row.local}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Footer */}
        <footer className="rounded-3xl border border-[#286344]/10 bg-white/90 px-6 py-5 text-xs text-[#20352B]/70 backdrop-blur">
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

      {/* Floating Cart Summary Pill when items waiting */}
      {((myCart?.items.length ?? 0) > 0 || guestCart.length > 0) && !showPlansDrawer && (
        <div className="fixed right-4 bottom-20 z-25 md:bottom-6">
          <button
            type="button"
            onClick={() => {
              setDrawerTab('cart');
              setShowPlansDrawer(true);
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-full bg-[#173E2A] px-5 py-3 text-xs font-bold text-white shadow-xl ring-2 ring-[#F5C66B]/60 transition hover:bg-[#286344]"
          >
            <ShoppingBag className="h-4 w-4 text-[#F5C66B]" />
            <span>
              {authUser?.customerId
                ? (myCart?.items ?? []).reduce((acc, i) => acc + i.qty, 0)
                : guestCart.reduce((acc, i) => acc + i.qty, 0)}{' '}
              pack(s) · Buy Once →
            </span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-20 flex items-center justify-around border-t border-[#286344]/15 bg-white/95 py-1.5 shadow-lg backdrop-blur-md md:hidden"
      >
        <a
          href="#"
          className="flex min-h-[46px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#286344]"
        >
          <Home className="h-4 w-4" />
          <span>{tr('nav.home')}</span>
        </a>
        <a
          href="#catalogue"
          className="flex min-h-[46px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#20352B]/75"
        >
          <LayoutGrid className="h-4 w-4" />
          <span>{tr('nav.catalogue')}</span>
        </a>
        <button
          type="button"
          onClick={() => (authUser ? setShowPlansDrawer(true) : setShowOtpModal(true))}
          className="flex min-h-[46px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#20352B]/75"
        >
          <CalendarDays className="h-4 w-4" />
          <span>{tr('nav.subscriptions')}</span>
        </button>
        <Link
          href="/admin"
          className="flex min-h-[46px] flex-col items-center justify-center px-3 text-[11px] font-semibold text-[#20352B]/75"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Admin</span>
        </Link>
      </nav>

      {/* Subscription Plan & Create Modal */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-5 rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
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

            <div className="grid grid-cols-3 gap-2">
              {(['DAILY', 'ALTERNATE', 'SELECTED_DAYS'] as const).map((freq) => (
                <button
                  key={freq}
                  type="button"
                  onClick={() => setPlanFrequency(freq)}
                  className={`min-h-[44px] cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    planFrequency === freq
                      ? 'border-[#286344] bg-[#286344] text-white'
                      : 'border-[#286344]/20 bg-[#F7FAF4] text-[#20352B]'
                  }`}
                >
                  {freq === 'DAILY'
                    ? 'Daily'
                    : freq === 'ALTERNATE'
                      ? 'Alternate'
                      : 'Custom Days'}
                </button>
              ))}
            </div>

            {planFrequency === 'SELECTED_DAYS' && (
              <div className="flex justify-between gap-1.5 rounded-2xl bg-[#F7FAF4] p-3">
                {WEEKDAY_CHIPS.map((w) => {
                  const active = selectedWeekdays.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() =>
                        setSelectedWeekdays((prev) =>
                          prev.includes(w.day)
                            ? prev.length > 1
                              ? prev.filter((d) => d !== w.day)
                              : prev
                            : [...prev, w.day]
                        )
                      }
                      className={`h-9 w-9 cursor-pointer rounded-full text-xs font-bold transition ${
                        active
                          ? 'bg-[#286344] text-white shadow-xs'
                          : 'bg-white text-[#20352B] ring-1 ring-[#286344]/20'
                      }`}
                    >
                      {w.short}
                    </button>
                  );
                })}
              </div>
            )}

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

            {subMessage && (
              <div className="rounded-xl bg-[#8DBF67]/25 p-3 text-xs font-bold text-[#20352B]">
                {subMessage}
              </div>
            )}

            <Button onClick={handleCreateSubscription} disabled={subBusy} className="w-full">
              {authUser?.customerId ? (subBusy ? 'Activating...' : tr('action.subscribe')) : tr('action.login')}
            </Button>
          </div>
        </div>
      )}

      {/* Customer Portal Drawer (Subscriptions, Cart/Checkout, Orders, Support) */}
      {showPlansDrawer && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#286344]">{tr('nav.profile')}</h2>
              <button
                type="button"
                onClick={() => setShowPlansDrawer(false)}
                className="min-h-[36px] min-w-[36px] rounded-xl text-sm text-[#20352B]/60 hover:bg-[#F7FAF4]"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 rounded-2xl bg-radiant-sunrise p-4 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-white/80">{tr('nav.wallet')}</div>
                  <div className="tabular-nums text-2xl font-extrabold">
                    {walletBalancePaise !== null ? formatInrPaise(walletBalancePaise, locale) : '—'}
                  </div>
                </div>
                {referralCode && (
                  <div className="rounded-xl bg-white/15 px-3 py-1.5 text-right text-[11px]">
                    <div className="text-white/75">Referral Code</div>
                    <div className="font-mono font-bold">{referralCode}</div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-white/15 pt-2.5 text-[11px]">
                <span className="text-white/80">Quick Top-Up:</span>
                {[25000, 50000, 100000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleWalletQuickTopUp(amt)}
                    className="cursor-pointer rounded-full bg-white/20 px-2.5 py-1 font-bold text-white transition hover:bg-white/30"
                  >
                    + ₹{amt / 100}
                  </button>
                ))}
              </div>
            </div>

            {/* Silent Morning Drop Toggle */}
            <div className="flex items-center justify-between rounded-2xl border border-[#286344]/15 bg-[#F6FAF3] px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#20352B]">
                <BellOff className="h-3.5 w-3.5 text-[#286344]" /> Morning Doorstep Drop:
              </span>
              <div className="flex gap-1.5">
                {(['SILENT_BAG', 'RING_BELL'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSaveDoorstepMode(m)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      doorstepMode === m
                        ? 'bg-[#286344] text-white'
                        : 'bg-white text-[#20352B]/75 ring-1 ring-[#286344]/15'
                    }`}
                  >
                    {m === 'SILENT_BAG' ? 'Silent Bag' : 'Ring Bell'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[#F7FAF4] p-1 text-xs font-semibold">
              {([
                ['subs', tr('nav.subscriptions')],
                [
                  'cart',
                  `Buy Once (${authUser?.customerId ? myCart?.items.reduce((a, b) => a + b.qty, 0) ?? 0 : guestCart.reduce((a, b) => a + b.qty, 0)})`,
                ],
                ['orders', `${tr('nav.orders')} (${myOrders.length})`],
                ['support', 'Support'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDrawerTab(key)}
                  className={`min-h-[36px] cursor-pointer rounded-xl px-2 py-1 transition ${
                    drawerTab === key ? 'bg-[#286344] text-white' : 'text-[#20352B]/75 hover:bg-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {drawerNotice && (
              <div className="rounded-xl bg-[#EEF5EE] px-3 py-2 text-xs font-semibold text-[#286344]">
                {drawerNotice}
              </div>
            )}

            {drawerTab === 'subs' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#286344]/12 bg-[#F7FAF4] p-2.5 text-[11px]">
                  <label className="space-y-1 font-semibold">
                    <span>Vacation From</span>
                    <input
                      type="date"
                      value={vacationFrom}
                      onChange={(e) => setVacationFrom(e.target.value)}
                      className="w-full rounded-lg border border-[#286344]/20 bg-white px-2 py-1"
                    />
                  </label>
                  <label className="space-y-1 font-semibold">
                    <span>Vacation To</span>
                    <input
                      type="date"
                      value={vacationTo}
                      onChange={(e) => setVacationTo(e.target.value)}
                      className="w-full rounded-lg border border-[#286344]/20 bg-white px-2 py-1"
                    />
                  </label>
                </div>
                {mySubs.length === 0 ? (
                  <p className="text-xs text-[#20352B]/70">No active subscriptions yet. Pick any dairy item below to subscribe.</p>
                ) : (
                  <ul className="max-h-64 space-y-2 overflow-y-auto">
                    {mySubs.map((s) => (
                      <li key={s.id} className="space-y-2 rounded-2xl border border-[#286344]/12 bg-[#F7FAF4] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-[#20352B]">{s.productName}</div>
                            <div className="text-[#20352B]/65">
                              {s.frequency} · {s.quantity} pack(s) · From {s.startDate}
                            </div>
                          </div>
                          <StatusChip label={s.state} tone={s.state === 'ACTIVE' ? 'green' : 'amber'} />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handlePauseTomorrow(s.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#286344]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#286344] hover:bg-[#EEF5EE]"
                          >
                            <PauseCircle className="h-3.5 w-3.5" /> {vacationFrom ? 'Pause Range' : tr('action.pause')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExtraPackTomorrow(s.id, s.quantity)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#286344]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#286344] hover:bg-[#EEF5EE]"
                          >
                            <Plus className="h-3.5 w-3.5" /> +1 Tomorrow
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLoadCalendar(s.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#286344]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#20352B]"
                          >
                            <CalendarDays className="h-3.5 w-3.5" /> 7-Day Calendar
                          </button>
                        </div>
                        {subCalendar?.subId === s.id && (
                          <div className="grid grid-cols-7 gap-1 pt-1 text-center text-[10px]">
                            {subCalendar.days.map((d) => (
                              <div
                                key={d.serviceDate}
                                className={`rounded-lg p-1 font-semibold ${
                                  d.eligible ? 'bg-[#8DBF67]/25 text-[#20352B]' : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                <div>{d.serviceDate.slice(5)}</div>
                                <div>{d.eligible ? `${d.effectiveQuantity}x` : 'OFF'}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {drawerTab === 'cart' && (
              <div className="space-y-3 text-xs">
                {((authUser?.customerId ? myCart?.items : guestCart) ?? []).length === 0 ? (
                  <p className="text-[#20352B]/70">
                    Your one-time basket is empty. Click &ldquo;{tr('action.buyOnce')}&rdquo; on any product to order once without a subscription.
                  </p>
                ) : (
                  <>
                    <div className="space-y-2 rounded-2xl bg-[#F7FAF4] p-3">
                      {(authUser?.customerId
                        ? (myCart?.items ?? []).map((item) => ({
                            key: item.id,
                            variantId: item.variantId,
                            name: item.productName ?? `SKU ${item.sku ?? item.variantId.slice(0, 8)}`,
                            packLabel: item.packSize ? `${item.packSize} ${item.unit}` : '',
                            pricePaise: item.pricePaise ?? '0',
                            qty: item.qty,
                          }))
                        : guestCart.map((g) => ({
                            key: g.variantId,
                            variantId: g.variantId,
                            name: g.productName,
                            packLabel: g.packLabel,
                            pricePaise: g.pricePaise,
                            qty: g.qty,
                          }))
                      ).map((item) => (
                        <div key={item.key} className="flex items-center justify-between gap-2 rounded-xl bg-white p-2.5 ring-1 ring-[#286344]/10">
                          <div>
                            <div className="font-bold text-[#20352B]">{item.name}</div>
                            <div className="text-[11px] text-[#20352B]/65">
                              {item.packLabel} {Number(item.pricePaise) > 0 ? `· ${formatInrPaise(item.pricePaise, locale)}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(item.variantId, item.qty - 1)}
                              className="h-7 w-7 cursor-pointer rounded-lg border border-[#286344]/20 font-bold text-[#286344]"
                            >
                              -
                            </button>
                            <span className="tabular-nums w-5 text-center font-bold">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(item.variantId, item.qty + 1)}
                              className="h-7 w-7 cursor-pointer rounded-lg border border-[#286344]/20 font-bold text-[#286344]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {!authUser?.customerId && (
                      <div className="space-y-1.5 rounded-2xl border border-[#286344]/12 bg-[#F7FAF4] p-3">
                        <div className="font-semibold text-[#286344]">Delivery PIN & Address</div>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            value={pin}
                            onChange={(e) => setPin(e.target.value)}
                            maxLength={6}
                            placeholder="PIN"
                            className="min-h-[36px] rounded-xl border border-[#286344]/20 bg-white px-2.5 text-xs"
                          />
                          <input
                            value={oneTimeAddressLine}
                            onChange={(e) => setOneTimeAddressLine(e.target.value)}
                            placeholder="House / Street Address"
                            className="col-span-2 min-h-[36px] rounded-xl border border-[#286344]/20 bg-white px-2.5 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="font-semibold text-[#20352B]">Payment Method (No Subscription Required)</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          ['COD', 'Pay on Delivery'],
                          ['GATEWAY', 'UPI / Card'],
                          ['PREPAID', 'Wallet'],
                        ] as const).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setOneTimePayMode(mode)}
                            className={`min-h-[36px] cursor-pointer rounded-xl px-2 py-1 text-[11px] font-bold transition ${
                              oneTimePayMode === mode
                                ? 'bg-[#286344] text-white'
                                : 'bg-[#F7FAF4] text-[#20352B] ring-1 ring-[#286344]/15'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {authUser?.customerId && (
                      <div className="flex gap-2">
                        <input
                          value={couponCode}
                          onChange={(e) => setCouponCode(e.target.value)}
                          placeholder="Coupon code (MORNING10)"
                          className="min-h-[38px] flex-1 rounded-xl border border-[#286344]/20 px-3 text-xs"
                        />
                        <Button variant="outline" onClick={handleRequestQuote} className="min-h-[38px] px-3 py-1 text-xs">
                          Check Quote
                        </Button>
                      </div>
                    )}

                    {myQuote && (
                      <div className="space-y-1.5 rounded-2xl border border-[#286344]/20 bg-[#EEF5EE] p-3">
                        <div className="flex justify-between">
                          <span>Delivery Date</span>
                          <span className="font-bold">{myQuote.nextEligibleDate}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Discount</span>
                          <span className="tabular-nums">-{formatInrPaise(myQuote.discountPaise, locale)}</span>
                        </div>
                        <div className="flex justify-between text-sm font-extrabold text-[#286344]">
                          <span>Total Payable</span>
                          <span className="tabular-nums">{formatInrPaise(myQuote.totalPaise, locale)}</span>
                        </div>
                      </div>
                    )}

                    <Button
                      onClick={authUser?.customerId ? handlePlaceOneTimeOrder : () => { setShowPlansDrawer(false); setShowOtpModal(true); }}
                      disabled={oneTimeBusy}
                      className="w-full text-xs"
                    >
                      {!authUser?.customerId
                        ? 'Sign in with OTP to Place One-Time Order'
                        : oneTimeBusy
                          ? 'Placing Order...'
                          : `Place One-Time Order (${oneTimePayMode})`}
                    </Button>
                  </>
                )}
              </div>
            )}

            {drawerTab === 'orders' && (
              <ul className="max-h-64 space-y-2 overflow-y-auto text-xs">
                {myOrders.length === 0 ? (
                  <p className="text-[#20352B]/70">No orders placed yet.</p>
                ) : (
                  myOrders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between rounded-2xl border border-[#286344]/12 bg-[#F7FAF4] p-3">
                      <div>
                        <div className="font-mono font-bold text-[#20352B]">{o.orderNo}</div>
                        <div className="text-[#20352B]/65">
                          {o.serviceDate} · {formatInrPaise(o.totalPaise, locale)}
                        </div>
                      </div>
                      <StatusChip label={o.fulfillmentState} tone={o.fulfillmentState === 'DELIVERED' ? 'green' : 'amber'} />
                    </li>
                  ))
                )}
              </ul>
            )}

            {drawerTab === 'support' && (
              <div className="space-y-3 text-xs">
                <form onSubmit={handleCreateTicket} className="space-y-2 rounded-2xl bg-[#F7FAF4] p-3">
                  <div className="flex items-center gap-1.5 font-bold text-[#286344]">
                    <MessageSquare className="h-3.5 w-3.5" /> Raise Support Ticket
                  </div>
                  <input
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Subject (e.g. Bottle pickup request)"
                    className="min-h-[36px] w-full rounded-xl border border-[#286344]/20 bg-white px-3"
                    required
                  />
                  <textarea
                    value={ticketBody}
                    onChange={(e) => setTicketBody(e.target.value)}
                    placeholder="Describe your issue..."
                    rows={2}
                    className="w-full rounded-xl border border-[#286344]/20 bg-white p-2.5"
                    required
                  />
                  <Button type="submit" className="min-h-[36px] px-3 py-1 text-xs">Submit Ticket</Button>
                </form>
                <ul className="max-h-36 space-y-1.5 overflow-y-auto">
                  {myTickets.map((t) => (
                    <li key={t.id} className="flex items-center justify-between rounded-xl border border-[#286344]/10 p-2">
                      <span className="font-semibold">{t.subject}</span>
                      <StatusChip label={t.status} tone={t.status === 'RESOLVED' ? 'green' : 'amber'} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customer OTP Login Modal */}
      {showOtpModal && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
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
