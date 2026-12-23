'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type {
  ActorRoleCode,
  AdminUserSummary,
  AuditLogDto,
  AuthUser,
  PermissionCode,
} from '@milk/contracts';
import { formatInrPaise } from '@milk/i18n';
import { BrandMark, Button, LanguageSwitcher, StatusChip, useAppLocale } from '@/components/ui';
import {
  Activity,
  BarChart3,
  Building2,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  HeadphonesIcon,
  KeyRound,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';

interface NavItem {
  key: string;
  labelKey: string;
  requiredPermission?: PermissionCode;
}

interface RoleSummary {
  id: string;
  code: ActorRoleCode;
  name: string;
  description: string | null;
  permissions: string[];
}

interface ServiceAreaRow {
  id: string;
  name: string;
  pin: string;
  cutoffLocal: string;
  deliveryWindow: string;
  status: string;
  hub: { id: string; name: string; code: string };
}

interface CustomerRow {
  id: string;
  customerNo: string;
  name: string;
  phoneE164: string;
  locale: string;
  billingMode: string;
  walletBalancePaise: string;
  status: string;
  subscriptionCount: number;
  orderCount: number;
  defaultAddress: { line1: string; pin: string } | null;
}

interface AdminProductRow {
  id: string;
  slug: string;
  nameEn: string;
  nameTa: string;
  nameMl: string;
  variants: Array<{ id: string; sku: string; packSize: number; unit: string; pricePaise: string }>;
}

interface SubscriptionRow {
  id: string;
  customerName: string;
  customerNo: string;
  productName: string;
  sku: string;
  state: string;
  billingMode: string;
  startDate: string;
  frequency: string;
  quantity: number;
  latestPause: string | null;
}

interface OrderRow {
  id: string;
  orderNo: string;
  serviceDate: string;
  customerName: string;
  hubName: string;
  fulfillmentState: string;
  paymentState: string;
  totalPaise: string;
  itemsSummary: string;
}

interface PoRow {
  id: string;
  poNo: string;
  supplierName: string;
  hubName: string;
  state: string;
  expectedDate: string;
  totalPaise: string;
  itemsSummary: string;
}

interface QcBatchRow {
  id: string;
  lotNo: string;
  sku: string;
  supplierName: string;
  expiresOn: string;
  qualityState: string;
  latestCheck: { fatPct: number | null; snfPct: number | null; temperatureC: number | null; result: string } | null;
}

interface StockBalanceRow {
  id: string;
  hubName: string;
  lotNo: string;
  sku: string;
  qualityState: string;
  expiresOn: string;
  onHand: number;
  reserved: number;
  available: number;
}

interface RouteRunRow {
  id: string;
  runNo: string;
  routeName: string;
  hubName: string;
  serviceDate: string;
  state: string;
  agentCode: string;
  stopCount: number;
}

interface FinancePayload {
  wallets: Array<{ id: string; customerName: string; customerNo: string; balancePaise: string; reservedPaise: string }>;
  invoices: Array<{ id: string; invoiceNo: string; customerName: string; period: string; totalPaise: string; state: string; dueDate: string }>;
  accounts: Array<{ id: string; accountCode: string; name: string; type: string }>;
  journals: Array<{ id: string; journalNo: string; postingDate: string; description: string; status: string }>;
}

interface CouponRow {
  id: string;
  code: string;
  type: string;
  value: number;
  validFrom: string;
  validUntil: string;
  active: boolean;
}

interface TicketRow {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  customerName: string;
  messageCount: number;
}

interface ReportsPayload {
  activeCustomers: number;
  activeSubscriptions: number;
  pausedSubscriptions: number;
  totalOrders: number;
  orderValuePaise: string;
  walletLiabilityPaise: string;
  totalOnHandPacks: number;
  totalReservedPacks: number;
  openTickets: number;
}

interface OrgSettingsPayload {
  orgName: string;
  slug: string;
  timezone: string;
  currency: string;
  defaultCutoffLocal: string;
  defaultDeliveryWindow: string;
  allowMonthlyCreditForApprovedOnly: boolean;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', labelKey: 'admin.sidebar.dashboard' },
  { key: 'customers', labelKey: 'admin.sidebar.customers', requiredPermission: 'customers.read' },
  { key: 'products', labelKey: 'admin.sidebar.products', requiredPermission: 'catalogue.read' },
  { key: 'subscriptions', labelKey: 'admin.sidebar.subscriptions', requiredPermission: 'subscriptions.read' },
  { key: 'orders', labelKey: 'admin.sidebar.orders', requiredPermission: 'orders.read' },
  { key: 'purchases', labelKey: 'admin.sidebar.purchases', requiredPermission: 'procurement.read' },
  { key: 'qc', labelKey: 'admin.sidebar.qc', requiredPermission: 'qc.inspect' },
  { key: 'inventory', labelKey: 'admin.sidebar.inventory', requiredPermission: 'inventory.read' },
  { key: 'distributors', labelKey: 'admin.sidebar.distributors', requiredPermission: 'service_areas.read' },
  { key: 'deliveries', labelKey: 'admin.sidebar.deliveries', requiredPermission: 'routes.read' },
  { key: 'finance', labelKey: 'admin.sidebar.finance', requiredPermission: 'finance.read' },
  { key: 'marketing', labelKey: 'admin.sidebar.marketing', requiredPermission: 'marketing.write' },
  { key: 'support', labelKey: 'admin.sidebar.support', requiredPermission: 'support.read' },
  { key: 'reports', labelKey: 'admin.sidebar.reports', requiredPermission: 'reports.read' },
  { key: 'users', labelKey: 'admin.sidebar.users', requiredPermission: 'users.read' },
  { key: 'settings', labelKey: 'admin.sidebar.settings', requiredPermission: 'org.manage' },
];

export default function AdminPortalPage() {
  const router = useRouter();
  const { locale, setLocale, tr } = useAppLocale();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Module states
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceAreaRow[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [adminProducts, setAdminProducts] = useState<AdminProductRow[]>([]);
  const [adminCategories, setAdminCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PoRow[]>([]);
  const [qcBatches, setQcBatches] = useState<QcBatchRow[]>([]);
  const [stockBalances, setStockBalances] = useState<StockBalanceRow[]>([]);
  const [routeRuns, setRouteRuns] = useState<RouteRunRow[]>([]);
  const [finance, setFinance] = useState<FinancePayload | null>(null);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [reports, setReports] = useState<ReportsPayload | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [settings, setSettings] = useState<OrgSettingsPayload | null>(null);
  const [userSearch, setUserSearch] = useState('');

  // Settings form state
  const [orgName, setOrgName] = useState('');
  const [cutoffLocal, setCutoffLocal] = useState('21:00');
  const [deliveryWindow, setDeliveryWindow] = useState('05:30-07:30');
  const [creditApprovedOnly, setCreditApprovedOnly] = useState(true);
  const [settingsReason, setSettingsReason] = useState('Updated pilot policy');
  const [savingSettings, setSavingSettings] = useState(false);

  // Quick creation forms
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newPhone, setNewPhone] = useState('+919000000222');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('PilotDev!2026');
  const [newRoleCode, setNewRoleCode] = useState<ActorRoleCode>('WAREHOUSE_STAFF');
  const [formError, setFormError] = useState<string | null>(null);

  const [couponCode, setCouponCode] = useState('');
  const [couponValue, setCouponValue] = useState('15');

  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaPin, setNewAreaPin] = useState('');

  const [newProdSku, setNewProdSku] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('4500');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = useCallback(async (me: AuthUser) => {
    const fetchJson = async (url: string) => {
      const r = await fetch(url, { credentials: 'include' });
      return r.ok ? r.json() : null;
    };

    const tasks: Promise<void>[] = [];
    if (me.permissions.includes('users.read')) {
      tasks.push(fetchJson('/api/v1/admin/users').then((d) => d?.data && setUsers(d.data)));
      tasks.push(fetchJson('/api/v1/admin/roles').then((d) => d?.data && setRoles(d.data)));
    }
    if (me.permissions.includes('service_areas.read')) {
      tasks.push(fetchJson('/api/v1/admin/service-areas').then((d) => d?.data && setServiceAreas(d.data)));
    }
    if (me.permissions.includes('customers.read')) {
      tasks.push(fetchJson('/api/v1/admin/customers').then((d) => d?.data && setCustomers(d.data)));
    }
    if (me.permissions.includes('catalogue.read')) {
      tasks.push(
        fetchJson('/api/v1/admin/products').then((d) => {
          if (d?.data) {
            setAdminProducts(d.data.products ?? []);
            setAdminCategories(d.data.categories ?? []);
          }
        })
      );
    }
    if (me.permissions.includes('subscriptions.read')) {
      tasks.push(fetchJson('/api/v1/admin/subscriptions').then((d) => d?.data && setSubscriptions(d.data)));
    }
    if (me.permissions.includes('orders.read')) {
      tasks.push(fetchJson('/api/v1/admin/orders').then((d) => d?.data && setOrders(d.data)));
    }
    if (me.permissions.includes('procurement.read')) {
      tasks.push(
        fetchJson('/api/v1/admin/procurement').then((d) => d?.data && setPurchaseOrders(d.data.purchaseOrders ?? []))
      );
    }
    if (me.permissions.includes('qc.inspect')) {
      tasks.push(fetchJson('/api/v1/admin/qc').then((d) => d?.data && setQcBatches(d.data)));
    }
    if (me.permissions.includes('inventory.read')) {
      tasks.push(
        fetchJson('/api/v1/admin/inventory').then((d) => d?.data && setStockBalances(d.data.balances ?? []))
      );
    }
    if (me.permissions.includes('routes.read')) {
      tasks.push(fetchJson('/api/v1/admin/deliveries').then((d) => d?.data && setRouteRuns(d.data.runs ?? [])));
    }
    if (me.permissions.includes('finance.read')) {
      tasks.push(fetchJson('/api/v1/admin/finance').then((d) => d?.data && setFinance(d.data)));
    }
    if (me.permissions.includes('marketing.write')) {
      tasks.push(fetchJson('/api/v1/admin/marketing').then((d) => d?.data && setCoupons(d.data)));
    }
    if (me.permissions.includes('support.read')) {
      tasks.push(fetchJson('/api/v1/admin/support').then((d) => d?.data && setTickets(d.data)));
    }
    if (me.permissions.includes('reports.read')) {
      tasks.push(fetchJson('/api/v1/admin/reports').then((d) => d?.data && setReports(d.data)));
    }
    if (me.permissions.includes('audit.read')) {
      tasks.push(fetchJson('/api/v1/admin/audit-logs').then((d) => d?.data && setAuditLogs(d.data)));
    }
    if (me.permissions.includes('org.manage')) {
      tasks.push(
        fetchJson('/api/v1/admin/settings').then((d) => {
          if (d?.data) {
            setSettings(d.data);
            setOrgName(d.data.orgName);
            setCutoffLocal(d.data.defaultCutoffLocal);
            setDeliveryWindow(d.data.defaultDeliveryWindow);
            setCreditApprovedOnly(d.data.allowMonthlyCreditForApprovedOnly);
          }
        })
      );
    }
    await Promise.all(tasks);
  }, []);

  useEffect(() => {
    fetch('/api/v1/me', { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) {
          router.replace('/admin/login');
          return;
        }
        const json = await res.json();
        const me = json.data as AuthUser;
        if (!me.roles.some((r) => r.roleCode !== 'CUSTOMER')) {
          router.replace('/admin/login');
          return;
        }
        setUser(me);
        await loadAll(me);
      })
      .finally(() => setLoading(false));
  }, [router, loadAll]);

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    router.replace('/admin/login');
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/v1/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          orgName,
          defaultCutoffLocal: cutoffLocal,
          defaultDeliveryWindow: deliveryWindow,
          allowMonthlyCreditForApprovedOnly: creditApprovedOnly,
          reason: settingsReason,
        }),
      });
      if (res.ok && user) {
        notify('Organization settings saved & audited.');
        await loadAll(user);
      } else {
        notify('Failed to update settings.');
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const res = await fetch('/api/v1/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        phoneE164: newPhone,
        email: newEmail || undefined,
        name: newName,
        password: newPassword || undefined,
        roleCode: newRoleCode,
        reason: 'Created in Operations Portal',
        locale,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFormError(tr(json?.error?.messageKey ?? 'error.validation'));
    } else {
      setShowCreateUser(false);
      setNewName('');
      setNewEmail('');
      notify('Staff user created & audited.');
      if (user) await loadAll(user);
    }
  }

  async function handleSubAction(subscriptionId: string, action: 'PAUSE' | 'RESUME' | 'CANCEL') {
    const res = await fetch('/api/v1/admin/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ subscriptionId, action }),
    });
    if (res.ok && user) {
      notify(`Subscription ${action.toLowerCase()}d.`);
      await loadAll(user);
    }
  }

  async function handleOrderState(orderId: string, fulfillmentState: string) {
    const res = await fetch('/api/v1/admin/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ orderId, fulfillmentState }),
    });
    if (res.ok && user) {
      notify(`Order updated to ${fulfillmentState}.`);
      await loadAll(user);
    }
  }

  async function handleQcDecision(batchId: string, qualityState: 'RELEASED' | 'QUARANTINED') {
    const res = await fetch('/api/v1/admin/qc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ batchId, qualityState }),
    });
    if (res.ok && user) {
      notify(`Batch marked ${qualityState}.`);
      await loadAll(user);
    }
  }

  async function handleStockAdjust(balanceId: string, deltaOnHand: number) {
    const res = await fetch('/api/v1/admin/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ balanceId, deltaOnHand, reason: 'Cycle count adjustment' }),
    });
    if (res.ok && user) {
      notify(`Stock adjusted (${deltaOnHand > 0 ? `+${deltaOnHand}` : deltaOnHand}).`);
      await loadAll(user);
    }
  }

  async function handleRouteState(runId: string, state: string) {
    const res = await fetch('/api/v1/admin/deliveries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ runId, state }),
    });
    if (res.ok && user) {
      notify(`Route run ${state}.`);
      await loadAll(user);
    }
  }

  async function handleTicketStatus(ticketId: string, status: string) {
    const res = await fetch('/api/v1/admin/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ ticketId, status }),
    });
    if (res.ok && user) {
      notify(`Ticket marked ${status}.`);
      await loadAll(user);
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/v1/admin/marketing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ code: couponCode, type: 'PERCENT', value: Number(couponValue) }),
    });
    if (res.ok && user) {
      setCouponCode('');
      notify('Coupon created.');
      await loadAll(user);
    }
  }

  async function handleCreateArea(e: React.FormEvent) {
    e.preventDefault();
    const hubId = serviceAreas[0]?.hub.id;
    if (!hubId) return;
    const res = await fetch('/api/v1/admin/service-areas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        hubId,
        name: newAreaName,
        pin: newAreaPin,
        cutoffLocal: '21:00',
        deliveryWindow: '05:30-07:30',
        reason: 'Added from Operations Portal',
      }),
    });
    if (res.ok && user) {
      setNewAreaName('');
      setNewAreaPin('');
      notify('Service area added.');
      await loadAll(user);
    }
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    const catId = adminCategories[0]?.id;
    if (!catId) return;
    const slug = newProdName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const res = await fetch('/api/v1/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        categoryId: catId,
        sku: newProdSku,
        slug,
        nameEn: newProdName,
        nameTa: newProdName,
        nameMl: newProdName,
        packSize: 500,
        unit: 'ml',
        amountPaise: Number(newProdPrice),
      }),
    });
    if (res.ok && user) {
      setNewProdSku('');
      setNewProdName('');
      notify('Product SKU created.');
      await loadAll(user);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.phoneE164.toLowerCase().includes(q) ||
        (u.email?.toLowerCase().includes(q) ?? false) ||
        u.roles.some((r) => r.roleCode.toLowerCase().includes(q))
    );
  }, [users, userSearch]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm font-semibold text-[#286344]">
        Loading operations portal...
      </div>
    );
  }
  if (!user) return null;

  const visibleNav = ADMIN_NAV_ITEMS.filter(
    (item) => !item.requiredPermission || user.permissions.includes(item.requiredPermission)
  );

  const sidebarContent = (
    <>
      <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-radiant-sunrise p-3 text-white shadow-sm">
        <BrandMark size={34} />
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{tr('nav.admin')}</div>
          <div className="truncate text-[11px] text-white/80">
            {user.roles.map((r) => r.roleName).join(', ')}
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
        {visibleNav.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setActiveTab(item.key);
              setMobileMenuOpen(false);
            }}
            className={`flex w-full cursor-pointer items-center rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
              activeTab === item.key
                ? 'bg-[#286344] text-white shadow-xs'
                : 'text-[#20352B]/85 hover:bg-[#8DBF67]/18 hover:text-[#286344]'
            }`}
          >
            {tr(item.labelKey)}
          </button>
        ))}
      </nav>

      <div className="mt-4 border-t border-[#286344]/10 pt-3">
        <Link
          href="/"
          className="block rounded-xl px-3 py-2 text-xs font-semibold text-[#286344] hover:bg-[#F7FAF4]"
        >
          ← {tr('nav.home')}
        </Link>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen text-[#20352B]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#286344]/12 bg-white/95 p-4 backdrop-blur md:flex">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="flex w-72 flex-col bg-white p-4 shadow-xl">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-2 text-[#20352B]/70 hover:bg-[#F7FAF4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
          <div className="flex-1 bg-black/35" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#286344]/12 bg-white/92 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-[#286344]/15 p-2 text-[#286344] md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#20352B]">
                  {user.name ?? user.email ?? user.phoneE164}
                </span>
                <StatusChip label={`${user.permissions.length} perms`} tone="green" />
              </div>
              <div className="text-xs text-[#20352B]/60">
                {tr(`admin.sidebar.${activeTab}`)} ·{' '}
                {user.roles.map((r) => `${r.roleCode}${r.hubName ? ` (${r.hubName})` : ''}`).join(', ')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher locale={locale} onChange={setLocale} />
            <Button variant="outline" onClick={handleLogout} className="min-h-[38px] px-3 py-1 text-xs">
              <LogOut className="h-3.5 w-3.5" />
              {tr('action.logout')}
            </Button>
          </div>
        </header>

        <main className="flex-1 space-y-6 p-4 sm:p-6">
          {toast && (
            <div className="rounded-2xl border border-[#8DBF67] bg-[#8DBF67]/25 px-4 py-3 text-xs font-bold text-[#20352B]">
              {toast}
            </div>
          )}

          {/* Radiant Banner on Dashboard */}
          {activeTab === 'dashboard' && (
            <section className="relative overflow-hidden rounded-3xl bg-radiant-sunrise p-6 text-white shadow-md">
              <div
                className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-20 mix-blend-overlay"
                style={{ backgroundImage: "url('/images/pasture-card-bg.jpg')" }}
              />
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#F5C66B]">
                    Chennai Pilot · Live Neon Operations
                  </div>
                  <h1 className="mt-1 text-2xl font-extrabold">
                    {settings?.orgName ?? tr('brand.name')}
                  </h1>
                  <p className="mt-1 text-xs text-white/85">
                    Cutoff {settings?.defaultCutoffLocal ?? '21:00'} IST · Window{' '}
                    {settings?.defaultDeliveryWindow ?? '05:30-07:30'} · All 16 RBAC modules active
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setActiveTab('orders')} className="min-h-[40px] text-xs">
                    Orders ({orders.length})
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setActiveTab('settings')}
                    className="min-h-[40px] border-white/30 bg-white/15 text-xs text-white hover:bg-white/25"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Settings
                  </Button>
                </div>
              </div>
            </section>
          )}

          {/* Dashboard KPI Cards */}
          {(activeTab === 'dashboard' || activeTab === 'reports') && (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                  <span>Active Customers</span>
                  <Users className="h-4 w-4 text-[#286344]" />
                </div>
                <div className="tabular-nums mt-2 text-2xl font-extrabold text-[#286344]">
                  {reports?.activeCustomers ?? customers.length}
                </div>
              </div>
              <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                  <span>Active / Paused Subs</span>
                  <CalendarClock className="h-4 w-4 text-[#286344]" />
                </div>
                <div className="tabular-nums mt-2 text-2xl font-extrabold text-[#20352B]">
                  {reports?.activeSubscriptions ?? 0} / {reports?.pausedSubscriptions ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                  <span>Stock On-Hand / Reserved</span>
                  <Warehouse className="h-4 w-4 text-[#286344]" />
                </div>
                <div className="tabular-nums mt-2 text-2xl font-extrabold text-[#20352B]">
                  {reports?.totalOnHandPacks ?? 0} / {reports?.totalReservedPacks ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                  <span>Wallet Liability</span>
                  <CreditCard className="h-4 w-4 text-[#286344]" />
                </div>
                <div className="tabular-nums mt-2 text-2xl font-extrabold text-[#286344]">
                  {formatInrPaise(reports?.walletLiabilityPaise ?? '0', locale)}
                </div>
              </div>
            </section>
          )}

          {/* Customers Tab */}
          {activeTab === 'customers' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <Users className="h-4 w-4 text-[#286344]" />
                Customers ({customers.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Customer No</th>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Phone</th>
                      <th className="py-2 pr-4">Billing</th>
                      <th className="py-2 pr-4">Wallet</th>
                      <th className="py-2 pr-4">Subs / Orders</th>
                      <th className="py-2">Address PIN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono">{c.customerNo}</td>
                        <td className="py-2.5 pr-4 font-semibold">{c.name}</td>
                        <td className="py-2.5 pr-4 font-mono">{c.phoneE164}</td>
                        <td className="py-2.5 pr-4">
                          <StatusChip label={c.billingMode} tone="neutral" />
                        </td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                          {formatInrPaise(c.walletBalancePaise, locale)}
                        </td>
                        <td className="py-2.5 pr-4">
                          {c.subscriptionCount} / {c.orderCount}
                        </td>
                        <td className="py-2.5">{c.defaultAddress?.pin ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Products Tab */}
          {activeTab === 'products' && (
            <section className="space-y-4">
              {user.permissions.includes('catalogue.write') && (
                <form
                  onSubmit={handleCreateProduct}
                  className="grid gap-3 rounded-3xl border border-[#286344]/12 bg-white p-5 sm:grid-cols-4"
                >
                  <input
                    value={newProdSku}
                    onChange={(e) => setNewProdSku(e.target.value)}
                    placeholder="SKU (e.g. NILA-LASSI-200)"
                    className="min-h-[42px] rounded-xl border border-[#286344]/20 px-3 text-xs"
                    required
                  />
                  <input
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    placeholder="Product Name"
                    className="min-h-[42px] rounded-xl border border-[#286344]/20 px-3 text-xs"
                    required
                  />
                  <input
                    type="number"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="Price (paise)"
                    className="min-h-[42px] rounded-xl border border-[#286344]/20 px-3 text-xs"
                    required
                  />
                  <Button type="submit" className="min-h-[42px] text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    Add SKU
                  </Button>
                </form>
              )}

              <div className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                  <Package className="h-4 w-4 text-[#286344]" />
                  Multilingual Catalogue ({adminProducts.length} products)
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                        <th className="py-2 pr-4">SKU</th>
                        <th className="py-2 pr-4">English</th>
                        <th className="py-2 pr-4">Tamil</th>
                        <th className="py-2 pr-4">Malayalam</th>
                        <th className="py-2">Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminProducts.map((p) => {
                        const v = p.variants[0];
                        return (
                          <tr key={p.id} className="border-b border-[#286344]/6">
                            <td className="py-2.5 pr-4 font-mono">{v?.sku ?? '—'}</td>
                            <td className="py-2.5 pr-4 font-semibold">{p.nameEn}</td>
                            <td className="py-2.5 pr-4">{p.nameTa}</td>
                            <td className="py-2.5 pr-4">{p.nameMl}</td>
                            <td className="tabular-nums py-2.5 font-bold text-[#286344]">
                              {v ? formatInrPaise(v.pricePaise, locale) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* Subscriptions Tab */}
          {activeTab === 'subscriptions' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <CalendarClock className="h-4 w-4 text-[#286344]" />
                Subscriptions ({subscriptions.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Customer</th>
                      <th className="py-2 pr-4">Product</th>
                      <th className="py-2 pr-4">Plan</th>
                      <th className="py-2 pr-4">State</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((s) => (
                      <tr key={s.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-semibold">{s.customerName}</td>
                        <td className="py-2.5 pr-4">
                          {s.productName} <span className="font-mono text-[10px]">({s.sku})</span>
                        </td>
                        <td className="py-2.5 pr-4">
                          {s.frequency} · {s.quantity} pack(s)
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusChip
                            label={s.state}
                            tone={s.state === 'ACTIVE' ? 'green' : s.state === 'PAUSED' ? 'amber' : 'red'}
                          />
                        </td>
                        <td className="flex gap-1.5 py-2">
                          {s.state === 'ACTIVE' && (
                            <Button
                              variant="outline"
                              className="min-h-[32px] px-2.5 py-1 text-[11px]"
                              onClick={() => handleSubAction(s.id, 'PAUSE')}
                            >
                              Pause
                            </Button>
                          )}
                          {s.state === 'PAUSED' && (
                            <Button
                              variant="secondary"
                              className="min-h-[32px] px-2.5 py-1 text-[11px]"
                              onClick={() => handleSubAction(s.id, 'RESUME')}
                            >
                              Resume
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Orders Tab */}
          {activeTab === 'orders' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <ShoppingBag className="h-4 w-4 text-[#286344]" />
                Daily Orders ({orders.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Order No</th>
                      <th className="py-2 pr-4">Service Date</th>
                      <th className="py-2 pr-4">Customer</th>
                      <th className="py-2 pr-4">Items</th>
                      <th className="py-2 pr-4">Total</th>
                      <th className="py-2 pr-4">State</th>
                      <th className="py-2">Update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono font-semibold">{o.orderNo}</td>
                        <td className="py-2.5 pr-4">{o.serviceDate}</td>
                        <td className="py-2.5 pr-4">{o.customerName}</td>
                        <td className="py-2.5 pr-4 font-mono">{o.itemsSummary}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                          {formatInrPaise(o.totalPaise, locale)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusChip label={o.fulfillmentState} tone="green" />
                        </td>
                        <td className="py-2">
                          <select
                            value={o.fulfillmentState}
                            onChange={(e) => handleOrderState(o.id, e.target.value)}
                            className="rounded-lg border border-[#286344]/20 bg-white px-2 py-1 text-[11px]"
                          >
                            {['PLANNED', 'LOCKED', 'ALLOCATED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'PARTIAL', 'FAILED', 'CANCELLED'].map(
                              (st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              )
                            )}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Purchases Tab */}
          {activeTab === 'purchases' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <ShoppingBag className="h-4 w-4 text-[#286344]" />
                Purchase Orders ({purchaseOrders.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">PO No</th>
                      <th className="py-2 pr-4">Supplier</th>
                      <th className="py-2 pr-4">Hub</th>
                      <th className="py-2 pr-4">Items</th>
                      <th className="py-2 pr-4">Total</th>
                      <th className="py-2">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchaseOrders.map((po) => (
                      <tr key={po.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono font-semibold">{po.poNo}</td>
                        <td className="py-2.5 pr-4">{po.supplierName}</td>
                        <td className="py-2.5 pr-4">{po.hubName}</td>
                        <td className="py-2.5 pr-4 font-mono">{po.itemsSummary}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                          {formatInrPaise(po.totalPaise, locale)}
                        </td>
                        <td className="py-2.5">
                          <StatusChip label={po.state} tone="green" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Quality Control Tab */}
          {activeTab === 'qc' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <ClipboardCheck className="h-4 w-4 text-[#286344]" />
                Quality Control & Batch Release ({qcBatches.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Lot No</th>
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">Supplier</th>
                      <th className="py-2 pr-4">Expires</th>
                      <th className="py-2 pr-4">Metrics</th>
                      <th className="py-2 pr-4">State</th>
                      <th className="py-2">Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qcBatches.map((b) => (
                      <tr key={b.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono font-semibold">{b.lotNo}</td>
                        <td className="py-2.5 pr-4 font-mono">{b.sku}</td>
                        <td className="py-2.5 pr-4">{b.supplierName}</td>
                        <td className="py-2.5 pr-4">{b.expiresOn}</td>
                        <td className="py-2.5 pr-4">
                          {b.latestCheck
                            ? `Fat ${b.latestCheck.fatPct ?? '—'}% · SNF ${b.latestCheck.snfPct ?? '—'}% · ${b.latestCheck.temperatureC ?? '—'}°C`
                            : 'Pending sample'}
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusChip
                            label={b.qualityState}
                            tone={b.qualityState === 'RELEASED' ? 'green' : 'amber'}
                          />
                        </td>
                        <td className="flex gap-1.5 py-2">
                          <Button
                            variant="secondary"
                            className="min-h-[32px] px-2.5 py-1 text-[11px]"
                            onClick={() => handleQcDecision(b.id, 'RELEASED')}
                          >
                            Release
                          </Button>
                          <Button
                            variant="outline"
                            className="min-h-[32px] px-2.5 py-1 text-[11px]"
                            onClick={() => handleQcDecision(b.id, 'QUARANTINED')}
                          >
                            Quarantine
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Inventory Tab */}
          {activeTab === 'inventory' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <Warehouse className="h-4 w-4 text-[#286344]" />
                Hub FEFO Stock Balances ({stockBalances.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Hub</th>
                      <th className="py-2 pr-4">Lot</th>
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">Expires</th>
                      <th className="py-2 pr-4">On Hand</th>
                      <th className="py-2 pr-4">Reserved</th>
                      <th className="py-2 pr-4">Available</th>
                      <th className="py-2">Adjust</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockBalances.map((s) => (
                      <tr key={s.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-semibold">{s.hubName}</td>
                        <td className="py-2.5 pr-4 font-mono">{s.lotNo}</td>
                        <td className="py-2.5 pr-4 font-mono">{s.sku}</td>
                        <td className="py-2.5 pr-4">{s.expiresOn}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold">{s.onHand}</td>
                        <td className="tabular-nums py-2.5 pr-4">{s.reserved}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">{s.available}</td>
                        <td className="flex gap-1.5 py-2">
                          <Button
                            variant="outline"
                            className="min-h-[30px] px-2 py-0.5 text-[11px]"
                            onClick={() => handleStockAdjust(s.id, 10)}
                          >
                            +10
                          </Button>
                          <Button
                            variant="outline"
                            className="min-h-[30px] px-2 py-0.5 text-[11px]"
                            onClick={() => handleStockAdjust(s.id, -5)}
                          >
                            -5
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Distributors & Service Areas */}
          {(activeTab === 'dashboard' || activeTab === 'distributors') && (
            <section className="space-y-4 rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Building2 className="h-4 w-4 text-[#286344]" />
                Chennai Pilot Hubs & Service Areas ({serviceAreas.length})
              </h2>

              {activeTab === 'distributors' && user.permissions.includes('service_areas.write') && (
                <form onSubmit={handleCreateArea} className="grid gap-3 sm:grid-cols-3">
                  <input
                    value={newAreaName}
                    onChange={(e) => setNewAreaName(e.target.value)}
                    placeholder="Area name (e.g. Adyar)"
                    className="min-h-[42px] rounded-xl border border-[#286344]/20 px-3 text-xs"
                    required
                  />
                  <input
                    value={newAreaPin}
                    onChange={(e) => setNewAreaPin(e.target.value)}
                    placeholder="6-digit PIN (e.g. 600020)"
                    maxLength={6}
                    className="min-h-[42px] rounded-xl border border-[#286344]/20 px-3 text-xs"
                    required
                  />
                  <Button type="submit" className="min-h-[42px] text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    Add Service Area
                  </Button>
                </form>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                {serviceAreas.map((area) => (
                  <div key={area.id} className="rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#286344]">{area.name}</span>
                      <StatusChip label={`PIN ${area.pin}`} tone="amber" />
                    </div>
                    <div className="mt-1.5 text-xs font-medium text-[#20352B]">{area.hub.name}</div>
                    <div className="mt-2 text-[11px] text-[#20352B]/70">
                      Cutoff: <strong>{area.cutoffLocal} IST</strong> · Window: <strong>{area.deliveryWindow}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Deliveries Tab */}
          {activeTab === 'deliveries' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <Truck className="h-4 w-4 text-[#286344]" />
                Route Runs & Rider Dispatch ({routeRuns.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Run No</th>
                      <th className="py-2 pr-4">Route</th>
                      <th className="py-2 pr-4">Service Date</th>
                      <th className="py-2 pr-4">Rider</th>
                      <th className="py-2 pr-4">Stops</th>
                      <th className="py-2 pr-4">State</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routeRuns.map((run) => (
                      <tr key={run.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono font-semibold">{run.runNo}</td>
                        <td className="py-2.5 pr-4">{run.routeName}</td>
                        <td className="py-2.5 pr-4">{run.serviceDate}</td>
                        <td className="py-2.5 pr-4 font-mono">{run.agentCode}</td>
                        <td className="py-2.5 pr-4">{run.stopCount}</td>
                        <td className="py-2.5 pr-4">
                          <StatusChip label={run.state} tone="green" />
                        </td>
                        <td className="flex gap-1.5 py-2">
                          <Button
                            variant="secondary"
                            className="min-h-[32px] px-2.5 py-1 text-[11px]"
                            onClick={() => handleRouteState(run.id, 'COMPLETED')}
                          >
                            Complete
                          </Button>
                          <Button
                            variant="outline"
                            className="min-h-[32px] px-2.5 py-1 text-[11px]"
                            onClick={() => handleRouteState(run.id, 'CLOSED')}
                          >
                            Close
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Finance Tab */}
          {activeTab === 'finance' && finance && (
            <section className="space-y-4">
              <div className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <CreditCard className="h-4 w-4 text-[#286344]" />
                  Invoices ({finance.invoices.length}) & Double-Entry Journals ({finance.journals.length})
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                        <th className="py-2 pr-4">Invoice No</th>
                        <th className="py-2 pr-4">Customer</th>
                        <th className="py-2 pr-4">Period</th>
                        <th className="py-2 pr-4">Total</th>
                        <th className="py-2">State</th>
                      </tr>
                    </thead>
                    <tbody>
                      {finance.invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-[#286344]/6">
                          <td className="py-2.5 pr-4 font-mono font-semibold">{inv.invoiceNo}</td>
                          <td className="py-2.5 pr-4">{inv.customerName}</td>
                          <td className="py-2.5 pr-4">{inv.period}</td>
                          <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                            {formatInrPaise(inv.totalPaise, locale)}
                          </td>
                          <td className="py-2.5">
                            <StatusChip label={inv.state} tone="green" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#286344]">
                  Posted Balanced Journals
                </h3>
                <ul className="space-y-2 text-xs">
                  {finance.journals.map((j) => (
                    <li key={j.id} className="flex items-center justify-between rounded-2xl bg-[#F7FAF4] p-3">
                      <span>
                        <strong className="font-mono">{j.journalNo}</strong> — {j.description}
                      </span>
                      <StatusChip label={j.status} tone="green" />
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* Marketing Tab */}
          {activeTab === 'marketing' && (
            <section className="space-y-4 rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Megaphone className="h-4 w-4 text-[#286344]" />
                Coupons & Campaigns ({coupons.length})
              </h2>
              <form onSubmit={handleCreateCoupon} className="grid gap-3 sm:grid-cols-3">
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Code (e.g. CHENNAI15)"
                  className="min-h-[42px] rounded-xl border border-[#286344]/20 px-3 text-xs"
                  required
                />
                <input
                  type="number"
                  value={couponValue}
                  onChange={(e) => setCouponValue(e.target.value)}
                  placeholder="Discount %"
                  className="min-h-[42px] rounded-xl border border-[#286344]/20 px-3 text-xs"
                  required
                />
                <Button type="submit" className="min-h-[42px] text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  Create Coupon
                </Button>
              </form>

              <div className="grid gap-3 sm:grid-cols-3">
                {coupons.map((c) => (
                  <div key={c.id} className="rounded-2xl border border-[#286344]/12 bg-[#F7FAF4] p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-[#286344]">{c.code}</span>
                      <StatusChip label={c.active ? 'ACTIVE' : 'INACTIVE'} tone="green" />
                    </div>
                    <div className="mt-1 text-xs font-semibold">
                      {c.type === 'PERCENT' ? `${c.value}% OFF` : formatInrPaise(String(c.value), locale)}
                    </div>
                    <div className="mt-1 text-[11px] text-[#20352B]/65">
                      {c.validFrom} → {c.validUntil}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Support Tab */}
          {activeTab === 'support' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <HeadphonesIcon className="h-4 w-4 text-[#286344]" />
                Customer Support Tickets ({tickets.length})
              </h2>
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-4 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#20352B]">{t.subject}</div>
                      <div className="mt-1 text-[#20352B]/70">
                        {t.customerName} · {t.category} · Priority {t.priority}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusChip label={t.status} tone={t.status === 'RESOLVED' ? 'green' : 'amber'} />
                      {t.status !== 'RESOLVED' && (
                        <Button
                          variant="secondary"
                          className="min-h-[34px] px-3 py-1 text-[11px]"
                          onClick={() => handleTicketStatus(t.id, 'RESOLVED')}
                        >
                          Resolve
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && reports && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <BarChart3 className="h-4 w-4 text-[#286344]" />
                Operational & Financial Summary
              </h2>
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-2xl bg-[#F7FAF4] p-4">
                  <div className="text-[#20352B]/65">Total Order Value</div>
                  <div className="tabular-nums mt-1 text-lg font-extrabold text-[#286344]">
                    {formatInrPaise(reports.orderValuePaise, locale)}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#F7FAF4] p-4">
                  <div className="text-[#20352B]/65">Total Orders</div>
                  <div className="tabular-nums mt-1 text-lg font-extrabold">{reports.totalOrders}</div>
                </div>
                <div className="rounded-2xl bg-[#F7FAF4] p-4">
                  <div className="text-[#20352B]/65">Open Support Tickets</div>
                  <div className="tabular-nums mt-1 text-lg font-extrabold">{reports.openTickets}</div>
                </div>
              </div>
            </section>
          )}

          {/* Users & Roles */}
          {(activeTab === 'dashboard' || activeTab === 'users') && users.length > 0 && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Users className="h-4 w-4 text-[#286344]" />
                  {tr('admin.sidebar.users')} ({filteredUsers.length})
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#20352B]/45" />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Filter users..."
                      className="min-h-[38px] w-full rounded-xl border border-[#286344]/20 pr-3 pl-8 text-xs"
                    />
                  </div>
                  {user.permissions.includes('users.write') && (
                    <Button onClick={() => setShowCreateUser(true)} className="min-h-[38px] px-3 py-1 text-xs">
                      <Plus className="h-3.5 w-3.5" />
                      Add Staff
                    </Button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Phone</th>
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2 pr-4">Roles / Hub Scope</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono">{u.phoneE164}</td>
                        <td className="py-2.5 pr-4">{u.email ?? '—'}</td>
                        <td className="py-2.5 pr-4">
                          <div className="flex flex-wrap gap-1">
                            {u.roles.map((r, idx) => (
                              <StatusChip
                                key={`${r.roleCode}-${idx}`}
                                label={`${r.roleCode}${r.hubName ? ` @ ${r.hubName}` : ''}`}
                                tone={r.roleCode === 'CUSTOMER' ? 'neutral' : 'green'}
                              />
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <StatusChip label={u.status} tone="green" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Settings Tab (Editable Org Policy + RBAC Matrix + Audit Logs) */}
          {activeTab === 'settings' && (
            <section className="space-y-6">
              {settings && (
                <form
                  onSubmit={handleSaveSettings}
                  className="space-y-4 rounded-3xl border border-[#286344]/12 bg-white p-6 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-base font-bold text-[#286344]">
                      <Settings className="h-4 w-4" />
                      Organization & Pilot Policy Settings
                    </h2>
                    <StatusChip label={`${settings.timezone} · ${settings.currency}`} tone="amber" />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>Organization Name</span>
                      <input
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                        required
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>Default Cutoff (IST HH:MM)</span>
                      <input
                        value={cutoffLocal}
                        onChange={(e) => setCutoffLocal(e.target.value)}
                        pattern="\d{2}:\d{2}"
                        className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                        required
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>Default Delivery Window</span>
                      <input
                        value={deliveryWindow}
                        onChange={(e) => setDeliveryWindow(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                        required
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>Audit Reason</span>
                      <input
                        value={settingsReason}
                        onChange={(e) => setSettingsReason(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                        required
                      />
                    </label>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={creditApprovedOnly}
                      onChange={(e) => setCreditApprovedOnly(e.target.checked)}
                      className="h-4 w-4 accent-[#286344]"
                    />
                    Restrict monthly credit billing to approved accounts only
                  </label>

                  <Button type="submit" disabled={savingSettings}>
                    {savingSettings ? 'Saving...' : tr('action.save')}
                  </Button>
                </form>
              )}

              {roles.length > 0 && (
                <div className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                    <KeyRound className="h-4 w-4 text-[#286344]" />
                    RBAC Role Matrix ({roles.length} actors)
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {roles.map((r) => (
                      <div key={r.id} className="rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#286344]">{r.name}</span>
                          <StatusChip label={`${r.permissions.length}`} tone="neutral" />
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-[#20352B]/60">{r.code}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Audit Logs on Dashboard & Settings */}
          {(activeTab === 'dashboard' || activeTab === 'settings') && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <Activity className="h-4 w-4 text-[#286344]" />
                Recent Audit Events ({auditLogs.length})
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#20352B]/65">No audit events recorded yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {auditLogs.slice(0, 10).map((log) => (
                    <li
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7FAF4] px-4 py-2.5"
                    >
                      <span>
                        <strong className="text-[#286344]">{log.action}</strong> on{' '}
                        <code>
                          {log.entityType}:{log.entityId}
                        </code>
                        {log.reason && ` — ${log.reason}`}
                      </span>
                      <span className="font-mono text-[10px] text-[#20352B]/55">{log.at}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Create Staff User Modal */}
      {showCreateUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#286344]">Create Staff User</h2>
              <button
                type="button"
                onClick={() => setShowCreateUser(false)}
                className="min-h-[36px] min-w-[36px] rounded-xl text-sm text-[#20352B]/60 hover:bg-[#F7FAF4]"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full Name"
                className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                required
              />
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone (+91...)"
                className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                required
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email (optional)"
                className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
              />
              <select
                value={newRoleCode}
                onChange={(e) => setNewRoleCode(e.target.value as ActorRoleCode)}
                className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 bg-white px-3 text-sm"
              >
                {roles
                  .filter((r) => r.code !== 'CUSTOMER')
                  .map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name} ({r.code})
                    </option>
                  ))}
              </select>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Initial Password"
                className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                minLength={8}
                required
              />
              {formError && <p className="text-xs font-semibold text-red-700">{formError}</p>}
              <Button type="submit" className="w-full">
                Create & Audit
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
