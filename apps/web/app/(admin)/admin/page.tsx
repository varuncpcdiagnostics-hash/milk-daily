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
import { AdminCrudModal, type CrudField } from '@/components/AdminCrudModal';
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
  Megaphone,
  Menu,
  Package,
  Pencil,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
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
  creditLimitPaise: string;
  walletBalancePaise: string;
  status: string;
  subscriptionCount: number;
  orderCount: number;
  defaultAddress: { line1: string; pin: string } | null;
}

interface AdminProductRow {
  id: string;
  slug: string;
  active: boolean;
  nameEn: string;
  nameTa: string;
  nameMl: string;
  variants: Array<{ id: string; sku: string; packSize: number; unit: string; pricePaise: string }>;
}

interface SubscriptionRow {
  id: string;
  customerId: string;
  customerName: string;
  customerNo: string;
  variantId: string;
  productName: string;
  sku: string;
  state: string;
  billingMode: string;
  startDate: string;
  frequency: string;
  quantity: number;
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
  hubId: string;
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
  agentId: string | null;
  agentCode: string;
  stopCount: number;
}

interface FinancePayload {
  customers: Array<{ id: string; name: string }>;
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

interface ModalState {
  title: string;
  submitLabel?: string;
  fields: CrudField[];
  initialValues: Record<string, string>;
  onSubmit: (values: Record<string, string>) => Promise<void>;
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

  // Module datasets
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceAreaRow[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [adminProducts, setAdminProducts] = useState<AdminProductRow[]>([]);
  const [adminCategories, setAdminCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PoRow[]>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string }>>([]);
  const [hubs, setHubs] = useState<Array<{ id: string; name: string }>>([]);
  const [variants, setVariants] = useState<Array<{ id: string; sku: string }>>([]);
  const [qcBatches, setQcBatches] = useState<QcBatchRow[]>([]);
  const [stockBalances, setStockBalances] = useState<StockBalanceRow[]>([]);
  const [stockBatchesList, setStockBatchesList] = useState<Array<{ id: string; lotNo: string; sku: string }>>([]);
  const [routes, setRoutes] = useState<Array<{ id: string; name: string }>>([]);
  const [agents, setAgents] = useState<Array<{ id: string; employeeCode: string }>>([]);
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

  // Unified Add/Edit Modal
  const [modal, setModal] = useState<ModalState | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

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
        fetchJson('/api/v1/admin/procurement').then((d) => {
          if (d?.data) {
            setPurchaseOrders(d.data.purchaseOrders ?? []);
            setSuppliers(d.data.suppliers ?? []);
            setHubs(d.data.hubs ?? []);
            setVariants(d.data.variants ?? []);
          }
        })
      );
    }
    if (me.permissions.includes('qc.inspect')) {
      tasks.push(
        fetchJson('/api/v1/admin/qc').then((d) => {
          if (d?.data) {
            setQcBatches(d.data.batches ?? []);
            if (d.data.suppliers) setSuppliers(d.data.suppliers);
            if (d.data.variants) setVariants(d.data.variants);
          }
        })
      );
    }
    if (me.permissions.includes('inventory.read')) {
      tasks.push(
        fetchJson('/api/v1/admin/inventory').then((d) => {
          if (d?.data) {
            setStockBalances(d.data.balances ?? []);
            setStockBatchesList(d.data.batches ?? []);
            if (d.data.hubs) setHubs(d.data.hubs);
          }
        })
      );
    }
    if (me.permissions.includes('routes.read')) {
      tasks.push(
        fetchJson('/api/v1/admin/deliveries').then((d) => {
          if (d?.data) {
            setRouteRuns(d.data.runs ?? []);
            setRoutes(d.data.routes ?? []);
            setAgents(d.data.agents ?? []);
          }
        })
      );
    }
    if (me.permissions.includes('finance.read')) {
      tasks.push(fetchJson('/api/v1/admin/finance').then((d) => d?.data && setFinance(d.data)));
    }
    if (me.permissions.includes('marketing.write')) {
      tasks.push(fetchJson('/api/v1/admin/marketing').then((d) => d?.data && setCoupons(d.data)));
    }
    if (me.permissions.includes('support.read')) {
      tasks.push(
        fetchJson('/api/v1/admin/support').then((d) => d?.data && setTickets(d.data.tickets ?? []))
      );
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

  async function apiMutate(
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body: Record<string, unknown>,
    successMsg: string
  ) {
    setModalError(null);
    setModalBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json?.error?.message ?? tr(json?.error?.messageKey ?? 'error.validation'));
        return false;
      }
      setModal(null);
      notify(successMsg);
      if (user) await loadAll(user);
      return true;
    } catch {
      setModalError(tr('error.generic'));
      return false;
    } finally {
      setModalBusy(false);
    }
  }

  async function handleDelete(url: string, label: string) {
    if (!window.confirm(`Delete or deactivate "${label}"?`)) return;
    const res = await fetch(url, { method: 'DELETE', credentials: 'include' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(json?.error?.message ?? 'Action blocked by policy.');
      return;
    }
    const mode = json?.data?.mode ? ` (${json.data.mode})` : '';
    notify(`Removed "${label}"${mode}.`);
    if (user) await loadAll(user);
  }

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

  // Modal openers per module
  const openAddCustomer = () =>
    setModal({
      title: 'Add Customer',
      fields: [
        { name: 'name', label: 'Full Name', required: true },
        { name: 'phoneE164', label: 'Phone (E.164)', required: true, placeholder: '+919000000301' },
        {
          name: 'billingMode',
          label: 'Billing Mode',
          type: 'select',
          options: [
            { value: 'PREPAID', label: 'Prepaid' },
            { value: 'MONTHLY_CREDIT', label: 'Monthly Credit' },
          ],
        },
        { name: 'creditLimitPaise', label: 'Credit Limit (paise)', type: 'number' },
        { name: 'pin', label: 'Chennai PIN', required: true },
        { name: 'addressLine1', label: 'Address Line 1', required: true },
      ],
      initialValues: {
        name: '',
        phoneE164: '+919000000301',
        billingMode: 'PREPAID',
        creditLimitPaise: '0',
        pin: '600024',
        addressLine1: 'Chennai Demo Street',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/customers', 'POST', v, 'Customer added.');
      },
    });

  const openEditCustomer = (c: CustomerRow) =>
    setModal({
      title: `Edit Customer (${c.customerNo})`,
      fields: [
        { name: 'name', label: 'Full Name', required: true },
        {
          name: 'billingMode',
          label: 'Billing Mode',
          type: 'select',
          options: [
            { value: 'PREPAID', label: 'Prepaid' },
            { value: 'MONTHLY_CREDIT', label: 'Monthly Credit' },
          ],
        },
        { name: 'creditLimitPaise', label: 'Credit Limit (paise)', type: 'number' },
        {
          name: 'status',
          label: 'Status',
          type: 'select',
          options: [
            { value: 'ACTIVE', label: 'ACTIVE' },
            { value: 'INACTIVE', label: 'INACTIVE' },
          ],
        },
      ],
      initialValues: {
        name: c.name,
        billingMode: c.billingMode,
        creditLimitPaise: c.creditLimitPaise,
        status: c.status,
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/customers', 'PATCH', { id: c.id, ...v }, 'Customer updated.');
      },
    });

  const openAddProduct = () =>
    setModal({
      title: 'Add Product SKU',
      fields: [
        {
          name: 'categoryId',
          label: 'Category',
          type: 'select',
          options: adminCategories.map((c) => ({ value: c.id, label: c.name })),
          required: true,
        },
        { name: 'sku', label: 'SKU Code', required: true, placeholder: 'NILA-LASSI-200' },
        { name: 'nameEn', label: 'Name (English)', required: true },
        { name: 'nameTa', label: 'Name (Tamil)', required: true },
        { name: 'nameMl', label: 'Name (Malayalam)', required: true },
        { name: 'packSize', label: 'Pack Size', type: 'number', required: true },
        { name: 'unit', label: 'Unit (ml / g / pcs)', required: true },
        { name: 'amountPaise', label: 'Price (paise)', type: 'number', required: true },
      ],
      initialValues: {
        categoryId: adminCategories[0]?.id ?? '',
        sku: '',
        nameEn: '',
        nameTa: '',
        nameMl: '',
        packSize: '500',
        unit: 'ml',
        amountPaise: '4500',
      },
      onSubmit: async (v) => {
        const slug = (v.nameEn ?? 'sku').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        await apiMutate('/api/v1/admin/products', 'POST', { ...v, slug }, 'Product SKU added.');
      },
    });

  const openEditProduct = (p: AdminProductRow) => {
    const v = p.variants[0];
    setModal({
      title: `Edit Product (${v?.sku ?? p.slug})`,
      fields: [
        { name: 'nameEn', label: 'Name (English)', required: true },
        { name: 'nameTa', label: 'Name (Tamil)', required: true },
        { name: 'nameMl', label: 'Name (Malayalam)', required: true },
        { name: 'packSize', label: 'Pack Size', type: 'number', required: true },
        { name: 'unit', label: 'Unit', required: true },
        { name: 'amountPaise', label: 'Price (paise)', type: 'number', required: true },
        {
          name: 'active',
          label: 'Active',
          type: 'select',
          options: [
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Inactive' },
          ],
        },
      ],
      initialValues: {
        nameEn: p.nameEn,
        nameTa: p.nameTa,
        nameMl: p.nameMl,
        packSize: String(v?.packSize ?? 500),
        unit: v?.unit ?? 'ml',
        amountPaise: v?.pricePaise ?? '0',
        active: p.active ? 'true' : 'false',
      },
      onSubmit: async (vals) => {
        await apiMutate(
          '/api/v1/admin/products',
          'PATCH',
          {
            id: p.id,
            variantId: v?.id,
            nameEn: vals.nameEn,
            nameTa: vals.nameTa,
            nameMl: vals.nameMl,
            packSize: Number(vals.packSize),
            unit: vals.unit,
            amountPaise: Number(vals.amountPaise),
            active: vals.active === 'true',
          },
          'Product updated.'
        );
      },
    });
  };

  const openAddSubscription = () =>
    setModal({
      title: 'Add Subscription',
      fields: [
        {
          name: 'customerId',
          label: 'Customer',
          type: 'select',
          options: customers.map((c) => ({ value: c.id, label: `${c.name} (${c.customerNo})` })),
          required: true,
        },
        {
          name: 'variantId',
          label: 'Product SKU',
          type: 'select',
          options: variants.map((v) => ({ value: v.id, label: v.sku })),
          required: true,
        },
        {
          name: 'frequency',
          label: 'Frequency',
          type: 'select',
          options: [
            { value: 'DAILY', label: 'DAILY' },
            { value: 'ALTERNATE', label: 'ALTERNATE' },
            { value: 'WEEKLY', label: 'WEEKLY' },
          ],
        },
        { name: 'quantity', label: 'Quantity (packs)', type: 'number', required: true },
        { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      ],
      initialValues: {
        customerId: customers[0]?.id ?? '',
        variantId: variants[0]?.id ?? '',
        frequency: 'DAILY',
        quantity: '1',
        startDate: '2026-12-25',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/subscriptions', 'POST', v, 'Subscription created.');
      },
    });

  const openEditSubscription = (s: SubscriptionRow) =>
    setModal({
      title: `Edit Subscription (${s.customerName})`,
      fields: [
        {
          name: 'frequency',
          label: 'Frequency',
          type: 'select',
          options: [
            { value: 'DAILY', label: 'DAILY' },
            { value: 'ALTERNATE', label: 'ALTERNATE' },
            { value: 'SELECTED_DAYS', label: 'SELECTED_DAYS' },
            { value: 'WEEKLY', label: 'WEEKLY' },
          ],
        },
        { name: 'quantity', label: 'Quantity (packs)', type: 'number', required: true },
        {
          name: 'state',
          label: 'State',
          type: 'select',
          options: [
            { value: 'ACTIVE', label: 'ACTIVE' },
            { value: 'PAUSED', label: 'PAUSED' },
            { value: 'CANCELLED', label: 'CANCELLED' },
          ],
        },
      ],
      initialValues: { frequency: s.frequency, quantity: String(s.quantity), state: s.state },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/subscriptions', 'PATCH', { id: s.id, ...v }, 'Subscription updated.');
      },
    });

  const openAddOrder = () =>
    setModal({
      title: 'Add Manual Order',
      fields: [
        {
          name: 'customerId',
          label: 'Customer',
          type: 'select',
          options: customers.map((c) => ({ value: c.id, label: c.name })),
          required: true,
        },
        {
          name: 'variantId',
          label: 'Product SKU',
          type: 'select',
          options: variants.map((v) => ({ value: v.id, label: v.sku })),
          required: true,
        },
        { name: 'quantity', label: 'Quantity', type: 'number', required: true },
        { name: 'serviceDate', label: 'Service Date', type: 'date', required: true },
      ],
      initialValues: {
        customerId: customers[0]?.id ?? '',
        variantId: variants[0]?.id ?? '',
        quantity: '2',
        serviceDate: '2026-12-25',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/orders', 'POST', v, 'Order created.');
      },
    });

  const openEditOrder = (o: OrderRow) =>
    setModal({
      title: `Edit Order (${o.orderNo})`,
      fields: [
        {
          name: 'fulfillmentState',
          label: 'Fulfillment State',
          type: 'select',
          options: ['PLANNED', 'LOCKED', 'ALLOCATED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'PARTIAL', 'FAILED', 'CANCELLED'].map(
            (x) => ({ value: x, label: x })
          ),
        },
        {
          name: 'paymentState',
          label: 'Payment State',
          type: 'select',
          options: ['UNPAID', 'AUTHORIZED', 'PAID', 'PARTIALLY_PAID', 'REFUNDED'].map((x) => ({ value: x, label: x })),
        },
      ],
      initialValues: { fulfillmentState: o.fulfillmentState, paymentState: o.paymentState },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/orders', 'PATCH', { id: o.id, ...v }, 'Order updated.');
      },
    });

  const openAddPo = () =>
    setModal({
      title: 'Add Purchase Order',
      fields: [
        {
          name: 'supplierId',
          label: 'Supplier',
          type: 'select',
          options: suppliers.map((s) => ({ value: s.id, label: s.name })),
          required: true,
        },
        {
          name: 'hubId',
          label: 'Destination Hub',
          type: 'select',
          options: hubs.map((h) => ({ value: h.id, label: h.name })),
          required: true,
        },
        {
          name: 'variantId',
          label: 'Product SKU',
          type: 'select',
          options: variants.map((v) => ({ value: v.id, label: v.sku })),
          required: true,
        },
        { name: 'orderedQty', label: 'Ordered Qty (packs)', type: 'number', required: true },
        { name: 'unitCostPaise', label: 'Unit Cost (paise)', type: 'number', required: true },
        { name: 'expectedDate', label: 'Expected Date', type: 'date', required: true },
      ],
      initialValues: {
        supplierId: suppliers[0]?.id ?? '',
        hubId: hubs[0]?.id ?? '',
        variantId: variants[0]?.id ?? '',
        orderedQty: '100',
        unitCostPaise: '2500',
        expectedDate: '2026-12-25',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/procurement', 'POST', v, 'Purchase order created.');
      },
    });

  const openEditPo = (po: PoRow) =>
    setModal({
      title: `Edit PO (${po.poNo})`,
      fields: [
        {
          name: 'state',
          label: 'State',
          type: 'select',
          options: ['DRAFT', 'SUBMITTED', 'APPROVED', 'SENT', 'PARTIAL_RECEIPT', 'CLOSED', 'CANCELLED'].map((x) => ({
            value: x,
            label: x,
          })),
        },
        { name: 'expectedDate', label: 'Expected Date', type: 'date', required: true },
      ],
      initialValues: { state: po.state, expectedDate: po.expectedDate },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/procurement', 'PATCH', { id: po.id, ...v }, 'PO updated.');
      },
    });

  const openAddQcBatch = () =>
    setModal({
      title: 'Add Stock Batch (QC Quarantine)',
      fields: [
        {
          name: 'supplierId',
          label: 'Supplier',
          type: 'select',
          options: suppliers.map((s) => ({ value: s.id, label: s.name })),
          required: true,
        },
        {
          name: 'variantId',
          label: 'Product SKU',
          type: 'select',
          options: variants.map((v) => ({ value: v.id, label: v.sku })),
          required: true,
        },
        { name: 'lotNo', label: 'Lot No', required: true, placeholder: 'LOT-20261224-B' },
        { name: 'expiresOn', label: 'Expiry Date', type: 'date', required: true },
        { name: 'costPaise', label: 'Unit Cost (paise)', type: 'number', required: true },
      ],
      initialValues: {
        supplierId: suppliers[0]?.id ?? '',
        variantId: variants[0]?.id ?? '',
        lotNo: `LOT-${Date.now().toString().slice(-6)}`,
        expiresOn: '2026-12-27',
        costPaise: '2500',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/qc', 'POST', v, 'Batch logged in quarantine.');
      },
    });

  const openEditQcBatch = (b: QcBatchRow) =>
    setModal({
      title: `Edit QC (${b.lotNo})`,
      fields: [
        {
          name: 'qualityState',
          label: 'Quality State',
          type: 'select',
          options: ['QUARANTINED', 'RELEASED', 'REJECTED', 'EXPIRED'].map((x) => ({ value: x, label: x })),
        },
        { name: 'fatPct', label: 'Fat %', type: 'number' },
        { name: 'snfPct', label: 'SNF %', type: 'number' },
        { name: 'temperatureC', label: 'Temperature (°C)', type: 'number' },
      ],
      initialValues: {
        qualityState: b.qualityState,
        fatPct: String(b.latestCheck?.fatPct ?? 4.2),
        snfPct: String(b.latestCheck?.snfPct ?? 8.5),
        temperatureC: String(b.latestCheck?.temperatureC ?? 3.9),
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/qc', 'PATCH', { id: b.id, ...v }, 'QC updated.');
      },
    });

  const openAddStock = () =>
    setModal({
      title: 'Add / Receive Hub Stock',
      fields: [
        {
          name: 'hubId',
          label: 'Hub',
          type: 'select',
          options: hubs.map((h) => ({ value: h.id, label: h.name })),
          required: true,
        },
        {
          name: 'batchId',
          label: 'Batch Lot',
          type: 'select',
          options: stockBatchesList.map((b) => ({ value: b.id, label: `${b.lotNo} (${b.sku})` })),
          required: true,
        },
        { name: 'onHand', label: 'Quantity (packs)', type: 'number', required: true },
      ],
      initialValues: { hubId: hubs[0]?.id ?? '', batchId: stockBatchesList[0]?.id ?? '', onHand: '50' },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/inventory', 'POST', v, 'Hub stock received.');
      },
    });

  const openEditStock = (s: StockBalanceRow) =>
    setModal({
      title: `Edit Stock (${s.hubName} · ${s.lotNo})`,
      fields: [
        { name: 'targetOnHand', label: `Target On-Hand (min ${s.reserved} reserved)`, type: 'number', required: true },
        { name: 'reason', label: 'Audit Reason', required: true },
      ],
      initialValues: { targetOnHand: String(s.onHand), reason: 'Physical stock count' },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/inventory', 'PATCH', { id: s.id, ...v }, 'Stock count updated.');
      },
    });

  const openAddArea = () =>
    setModal({
      title: 'Add Service Area',
      fields: [
        {
          name: 'hubId',
          label: 'Assigned Hub',
          type: 'select',
          options: hubs.map((h) => ({ value: h.id, label: h.name })),
          required: true,
        },
        { name: 'name', label: 'Area Name', required: true, placeholder: 'Adyar' },
        { name: 'pin', label: '6-Digit PIN', required: true, placeholder: '600020' },
        { name: 'cutoffLocal', label: 'Cutoff (IST HH:MM)', required: true },
        { name: 'deliveryWindow', label: 'Delivery Window', required: true },
      ],
      initialValues: {
        hubId: hubs[0]?.id ?? serviceAreas[0]?.hub.id ?? '',
        name: '',
        pin: '',
        cutoffLocal: '21:00',
        deliveryWindow: '05:30-07:30',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/service-areas', 'POST', { ...v, reason: 'Added in portal' }, 'Service area added.');
      },
    });

  const openEditArea = (a: ServiceAreaRow) =>
    setModal({
      title: `Edit Service Area (${a.name})`,
      fields: [
        { name: 'name', label: 'Area Name', required: true },
        { name: 'pin', label: '6-Digit PIN', required: true },
        { name: 'cutoffLocal', label: 'Cutoff (IST HH:MM)', required: true },
        { name: 'deliveryWindow', label: 'Delivery Window', required: true },
        {
          name: 'status',
          label: 'Status',
          type: 'select',
          options: [
            { value: 'ACTIVE', label: 'ACTIVE' },
            { value: 'INACTIVE', label: 'INACTIVE' },
          ],
        },
      ],
      initialValues: {
        name: a.name,
        pin: a.pin,
        cutoffLocal: a.cutoffLocal,
        deliveryWindow: a.deliveryWindow,
        status: a.status,
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/service-areas', 'PATCH', { id: a.id, ...v }, 'Service area updated.');
      },
    });

  const openAddRun = () =>
    setModal({
      title: 'Add Route Run',
      fields: [
        {
          name: 'routeId',
          label: 'Route',
          type: 'select',
          options: routes.map((r) => ({ value: r.id, label: r.name })),
          required: true,
        },
        {
          name: 'agentId',
          label: 'Delivery Rider',
          type: 'select',
          options: [{ value: '', label: 'Unassigned' }, ...agents.map((a) => ({ value: a.id, label: a.employeeCode }))],
        },
        { name: 'serviceDate', label: 'Service Date', type: 'date', required: true },
        { name: 'runNo', label: 'Run Number', required: true },
      ],
      initialValues: {
        routeId: routes[0]?.id ?? '',
        agentId: agents[0]?.id ?? '',
        serviceDate: '2026-12-25',
        runNo: `RUN-${Date.now().toString().slice(-3)}`,
      },
      onSubmit: async (v) => {
        await apiMutate(
          '/api/v1/admin/deliveries',
          'POST',
          { ...v, agentId: v.agentId || undefined },
          'Route run created.'
        );
      },
    });

  const openEditRun = (run: RouteRunRow) =>
    setModal({
      title: `Edit Route Run (${run.runNo})`,
      fields: [
        {
          name: 'state',
          label: 'Run State',
          type: 'select',
          options: ['PLANNED', 'DISPATCHED', 'COMPLETED', 'CLOSED'].map((x) => ({ value: x, label: x })),
        },
        {
          name: 'agentId',
          label: 'Assigned Rider',
          type: 'select',
          options: [{ value: '', label: 'Unassigned' }, ...agents.map((a) => ({ value: a.id, label: a.employeeCode }))],
        },
      ],
      initialValues: { state: run.state, agentId: run.agentId ?? '' },
      onSubmit: async (v) => {
        await apiMutate(
          '/api/v1/admin/deliveries',
          'PATCH',
          { id: run.id, state: v.state, agentId: v.agentId || null },
          'Route run updated.'
        );
      },
    });

  const openAddInvoice = () =>
    setModal({
      title: 'Add Customer Invoice',
      fields: [
        {
          name: 'customerId',
          label: 'Customer',
          type: 'select',
          options: (finance?.customers ?? customers).map((c) => ({ value: c.id, label: c.name })),
          required: true,
        },
        { name: 'totalPaise', label: 'Total Amount (paise)', type: 'number', required: true },
        { name: 'dueDate', label: 'Due Date', type: 'date', required: true },
      ],
      initialValues: {
        customerId: (finance?.customers[0]?.id ?? customers[0]?.id) ?? '',
        totalPaise: '64000',
        dueDate: '2026-12-31',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/finance', 'POST', v, 'Invoice issued.');
      },
    });

  const openEditInvoice = (inv: FinancePayload['invoices'][number]) =>
    setModal({
      title: `Edit Invoice (${inv.invoiceNo})`,
      fields: [
        {
          name: 'state',
          label: 'Invoice State',
          type: 'select',
          options: ['ISSUED', 'PAID', 'PARTIALLY_PAID', 'VOID'].map((x) => ({ value: x, label: x })),
        },
        { name: 'dueDate', label: 'Due Date', type: 'date', required: true },
      ],
      initialValues: { state: inv.state, dueDate: inv.dueDate },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/finance', 'PATCH', { id: inv.id, ...v }, 'Invoice updated.');
      },
    });

  const openAddJournal = () =>
    setModal({
      title: 'Post Balanced Journal Entry',
      fields: [
        {
          name: 'debitAccountId',
          label: 'Debit Account',
          type: 'select',
          options: (finance?.accounts ?? []).map((a) => ({ value: a.id, label: `${a.accountCode} · ${a.name}` })),
          required: true,
        },
        {
          name: 'creditAccountId',
          label: 'Credit Account',
          type: 'select',
          options: (finance?.accounts ?? []).map((a) => ({ value: a.id, label: `${a.accountCode} · ${a.name}` })),
          required: true,
        },
        { name: 'amountPaise', label: 'Amount (paise)', type: 'number', required: true },
        { name: 'description', label: 'Description', required: true },
      ],
      initialValues: {
        debitAccountId: finance?.accounts[0]?.id ?? '',
        creditAccountId: finance?.accounts[1]?.id ?? finance?.accounts[0]?.id ?? '',
        amountPaise: '50000',
        description: 'Manual settlement adjustment',
      },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/finance', 'POST', v, 'Balanced journal posted.');
      },
    });

  const openAddCoupon = () =>
    setModal({
      title: 'Add Marketing Coupon',
      fields: [
        { name: 'code', label: 'Coupon Code', required: true, placeholder: 'PONGAL20' },
        {
          name: 'type',
          label: 'Type',
          type: 'select',
          options: [
            { value: 'PERCENT', label: 'Percentage (%)' },
            { value: 'FLAT_PAISE', label: 'Flat (paise)' },
          ],
        },
        { name: 'value', label: 'Value (% or paise)', type: 'number', required: true },
      ],
      initialValues: { code: '', type: 'PERCENT', value: '15' },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/marketing', 'POST', v, 'Coupon created.');
      },
    });

  const openEditCoupon = (c: CouponRow) =>
    setModal({
      title: `Edit Coupon (${c.code})`,
      fields: [
        { name: 'code', label: 'Code', required: true },
        { name: 'value', label: 'Value', type: 'number', required: true },
        {
          name: 'active',
          label: 'Active',
          type: 'select',
          options: [
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Inactive' },
          ],
        },
      ],
      initialValues: { code: c.code, value: String(c.value), active: c.active ? 'true' : 'false' },
      onSubmit: async (v) => {
        await apiMutate(
          '/api/v1/admin/marketing',
          'PATCH',
          { id: c.id, code: v.code, value: Number(v.value), active: v.active === 'true' },
          'Coupon updated.'
        );
      },
    });

  const openAddTicket = () =>
    setModal({
      title: 'Create Support Ticket',
      fields: [
        {
          name: 'customerId',
          label: 'Customer',
          type: 'select',
          options: customers.map((c) => ({ value: c.id, label: c.name })),
          required: true,
        },
        { name: 'subject', label: 'Subject', required: true },
        {
          name: 'category',
          label: 'Category',
          type: 'select',
          options: ['MISSED_DELIVERY', 'SPOILAGE', 'BILL_ISSUE', 'OTHER'].map((x) => ({ value: x, label: x })),
        },
        {
          name: 'priority',
          label: 'Priority',
          type: 'select',
          options: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((x) => ({ value: x, label: x })),
        },
      ],
      initialValues: { customerId: customers[0]?.id ?? '', subject: '', category: 'OTHER', priority: 'MEDIUM' },
      onSubmit: async (v) => {
        await apiMutate('/api/v1/admin/support', 'POST', v, 'Support ticket created.');
      },
    });

  const openEditTicket = (t: TicketRow) =>
    setModal({
      title: 'Edit Support Ticket',
      fields: [
        { name: 'subject', label: 'Subject', required: true },
        {
          name: 'priority',
          label: 'Priority',
          type: 'select',
          options: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((x) => ({ value: x, label: x })),
        },
        {
          name: 'status',
          label: 'Status',
          type: 'select',
          options: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((x) => ({ value: x, label: x })),
        },
        { name: 'replyBody', label: 'Public Reply (optional)' },
      ],
      initialValues: { subject: t.subject, priority: t.priority, status: t.status, replyBody: '' },
      onSubmit: async (v) => {
        await apiMutate(
          '/api/v1/admin/support',
          'PATCH',
          { id: t.id, subject: v.subject, priority: v.priority, status: v.status, replyBody: v.replyBody || undefined },
          'Ticket updated.'
        );
      },
    });

  const openAddUser = () =>
    setModal({
      title: 'Add Staff User',
      fields: [
        { name: 'name', label: 'Full Name', required: true },
        { name: 'phoneE164', label: 'Phone (E.164)', required: true },
        { name: 'email', label: 'Email (optional)', type: 'email' },
        {
          name: 'roleCode',
          label: 'Role',
          type: 'select',
          options: roles.filter((r) => r.code !== 'CUSTOMER').map((r) => ({ value: r.code, label: r.name })),
        },
        { name: 'password', label: 'Password', type: 'password', required: true },
      ],
      initialValues: {
        name: '',
        phoneE164: '+919000000222',
        email: '',
        roleCode: 'WAREHOUSE_STAFF',
        password: 'PilotDev!2026',
      },
      onSubmit: async (v) => {
        await apiMutate(
          '/api/v1/admin/users',
          'POST',
          { ...v, email: v.email || undefined, reason: 'Added in portal', locale },
          'Staff user created.'
        );
      },
    });

  const openEditUser = (u: AdminUserSummary) =>
    setModal({
      title: `Edit User (${u.phoneE164})`,
      fields: [
        { name: 'email', label: 'Email', type: 'email' },
        {
          name: 'status',
          label: 'Status',
          type: 'select',
          options: ['ACTIVE', 'SUSPENDED', 'DISABLED'].map((x) => ({ value: x, label: x })),
        },
        {
          name: 'roleCode',
          label: 'Primary Role',
          type: 'select',
          options: roles.map((r) => ({ value: r.code, label: r.name })),
        },
      ],
      initialValues: {
        email: u.email ?? '',
        status: u.status,
        roleCode: u.roles[0]?.roleCode ?? 'CUSTOMER',
      },
      onSubmit: async (v) => {
        await apiMutate(
          '/api/v1/admin/users',
          'PATCH',
          { id: u.id, email: v.email || null, status: v.status, roleCode: v.roleCode },
          'User updated.'
        );
      },
    });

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
                {tr(`admin.sidebar.${activeTab}`)} · Full CRUD (Add / Edit / Delete) enabled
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
                  <h1 className="mt-1 text-2xl font-extrabold">{settings?.orgName ?? tr('brand.name')}</h1>
                  <p className="mt-1 text-xs text-white/85">
                    Cutoff {settings?.defaultCutoffLocal ?? '21:00'} IST · Window{' '}
                    {settings?.defaultDeliveryWindow ?? '05:30-07:30'} · Add, Edit & Delete enabled across all modules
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

          {/* KPI Summary */}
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
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Users className="h-4 w-4 text-[#286344]" />
                  Customers ({customers.length})
                </h2>
                <Button onClick={openAddCustomer} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Customer
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">No</th>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Phone</th>
                      <th className="py-2 pr-4">Billing</th>
                      <th className="py-2 pr-4">Wallet</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono">{c.customerNo}</td>
                        <td className="py-2.5 pr-4 font-semibold">{c.name}</td>
                        <td className="py-2.5 pr-4 font-mono">{c.phoneE164}</td>
                        <td className="py-2.5 pr-4"><StatusChip label={c.billingMode} tone="neutral" /></td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                          {formatInrPaise(c.walletBalancePaise, locale)}
                        </td>
                        <td className="py-2.5 pr-4"><StatusChip label={c.status} tone={c.status === 'ACTIVE' ? 'green' : 'amber'} /></td>
                        <td className="flex gap-1.5 py-2">
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditCustomer(c)}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/customers?id=${c.id}`, c.name)}>
                            <Trash2 className="h-3 w-3" /> Delete
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Products Tab */}
          {activeTab === 'products' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Package className="h-4 w-4 text-[#286344]" />
                  Multilingual Catalogue ({adminProducts.length})
                </h2>
                <Button onClick={openAddProduct} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Product SKU
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">English</th>
                      <th className="py-2 pr-4">Tamil</th>
                      <th className="py-2 pr-4">Price</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Actions</th>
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
                          <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                            {v ? formatInrPaise(v.pricePaise, locale) : '—'}
                          </td>
                          <td className="py-2.5 pr-4">
                            <StatusChip label={p.active ? 'ACTIVE' : 'INACTIVE'} tone={p.active ? 'green' : 'amber'} />
                          </td>
                          <td className="flex gap-1.5 py-2">
                            <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditProduct(p)}>
                              <Pencil className="h-3 w-3" /> Edit
                            </Button>
                            <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/products?id=${p.id}`, p.nameEn)}>
                              <Trash2 className="h-3 w-3" /> Delete
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Subscriptions Tab */}
          {activeTab === 'subscriptions' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <CalendarClock className="h-4 w-4 text-[#286344]" />
                  Subscriptions ({subscriptions.length})
                </h2>
                <Button onClick={openAddSubscription} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Subscription
                </Button>
              </div>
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
                        <td className="py-2.5 pr-4">{s.productName} ({s.sku})</td>
                        <td className="py-2.5 pr-4">{s.frequency} · {s.quantity} pack(s)</td>
                        <td className="py-2.5 pr-4"><StatusChip label={s.state} tone={s.state === 'ACTIVE' ? 'green' : 'amber'} /></td>
                        <td className="flex gap-1.5 py-2">
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditSubscription(s)}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/subscriptions?id=${s.id}`, `${s.customerName} - ${s.sku}`)}>
                            <Trash2 className="h-3 w-3" /> Delete
                          </Button>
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
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <ShoppingBag className="h-4 w-4 text-[#286344]" />
                  Daily Orders ({orders.length})
                </h2>
                <Button onClick={openAddOrder} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Order
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Order No</th>
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Customer</th>
                      <th className="py-2 pr-4">Items</th>
                      <th className="py-2 pr-4">Total</th>
                      <th className="py-2 pr-4">State</th>
                      <th className="py-2">Actions</th>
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
                        <td className="py-2.5 pr-4"><StatusChip label={o.fulfillmentState} tone="green" /></td>
                        <td className="flex gap-1.5 py-2">
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditOrder(o)}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/orders?id=${o.id}`, o.orderNo)}>
                            <Trash2 className="h-3 w-3" /> Delete
                          </Button>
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
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <ShoppingBag className="h-4 w-4 text-[#286344]" />
                  Purchase Orders ({purchaseOrders.length})
                </h2>
                <Button onClick={openAddPo} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add PO
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">PO No</th>
                      <th className="py-2 pr-4">Supplier</th>
                      <th className="py-2 pr-4">Hub</th>
                      <th className="py-2 pr-4">Total</th>
                      <th className="py-2 pr-4">State</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchaseOrders.map((po) => (
                      <tr key={po.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono font-semibold">{po.poNo}</td>
                        <td className="py-2.5 pr-4">{po.supplierName}</td>
                        <td className="py-2.5 pr-4">{po.hubName}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                          {formatInrPaise(po.totalPaise, locale)}
                        </td>
                        <td className="py-2.5 pr-4"><StatusChip label={po.state} tone="green" /></td>
                        <td className="flex gap-1.5 py-2">
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditPo(po)}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/procurement?id=${po.id}`, po.poNo)}>
                            <Trash2 className="h-3 w-3" /> Delete
                          </Button>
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
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <ClipboardCheck className="h-4 w-4 text-[#286344]" />
                  Quality Control & Batches ({qcBatches.length})
                </h2>
                <Button onClick={openAddQcBatch} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Batch
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Lot No</th>
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">Expires</th>
                      <th className="py-2 pr-4">Metrics</th>
                      <th className="py-2 pr-4">State</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qcBatches.map((b) => (
                      <tr key={b.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-mono font-semibold">{b.lotNo}</td>
                        <td className="py-2.5 pr-4 font-mono">{b.sku}</td>
                        <td className="py-2.5 pr-4">{b.expiresOn}</td>
                        <td className="py-2.5 pr-4">
                          {b.latestCheck
                            ? `Fat ${b.latestCheck.fatPct ?? '—'}% · SNF ${b.latestCheck.snfPct ?? '—'}%`
                            : 'Pending sample'}
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusChip label={b.qualityState} tone={b.qualityState === 'RELEASED' ? 'green' : 'amber'} />
                        </td>
                        <td className="flex gap-1.5 py-2">
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditQcBatch(b)}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/qc?id=${b.id}`, b.lotNo)}>
                            <Trash2 className="h-3 w-3" /> Delete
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
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Warehouse className="h-4 w-4 text-[#286344]" />
                  Hub FEFO Stock Balances ({stockBalances.length})
                </h2>
                <Button onClick={openAddStock} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Stock
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Hub</th>
                      <th className="py-2 pr-4">Lot</th>
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">On Hand</th>
                      <th className="py-2 pr-4">Reserved</th>
                      <th className="py-2 pr-4">Available</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockBalances.map((s) => (
                      <tr key={s.id} className="border-b border-[#286344]/6">
                        <td className="py-2.5 pr-4 font-semibold">{s.hubName}</td>
                        <td className="py-2.5 pr-4 font-mono">{s.lotNo}</td>
                        <td className="py-2.5 pr-4 font-mono">{s.sku}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold">{s.onHand}</td>
                        <td className="tabular-nums py-2.5 pr-4">{s.reserved}</td>
                        <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">{s.available}</td>
                        <td className="flex gap-1.5 py-2">
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditStock(s)}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/inventory?id=${s.id}`, `${s.hubName} ${s.lotNo}`)}>
                            <Trash2 className="h-3 w-3" /> Delete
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
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Building2 className="h-4 w-4 text-[#286344]" />
                  Chennai Pilot Hubs & Service Areas ({serviceAreas.length})
                </h2>
                {user.permissions.includes('service_areas.write') && (
                  <Button onClick={openAddArea} className="min-h-[38px] px-3 py-1 text-xs">
                    <Plus className="h-3.5 w-3.5" /> Add Service Area
                  </Button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {serviceAreas.map((area) => (
                  <div key={area.id} className="flex flex-col justify-between rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#286344]">{area.name}</span>
                        <StatusChip label={`PIN ${area.pin}`} tone="amber" />
                      </div>
                      <div className="mt-1.5 text-xs font-medium text-[#20352B]">{area.hub.name}</div>
                      <div className="mt-2 text-[11px] text-[#20352B]/70">
                        Cutoff: <strong>{area.cutoffLocal} IST</strong> · Window: <strong>{area.deliveryWindow}</strong> · {area.status}
                      </div>
                    </div>
                    {user.permissions.includes('service_areas.write') && (
                      <div className="mt-3 flex gap-1.5 border-t border-[#286344]/10 pt-2.5">
                        <Button variant="outline" className="min-h-[32px] flex-1 px-2 py-1 text-[11px]" onClick={() => openEditArea(area)}>
                          <Pencil className="h-3 w-3" /> Edit
                        </Button>
                        <Button variant="outline" className="min-h-[32px] flex-1 px-2 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/service-areas?id=${area.id}`, area.name)}>
                          <Trash2 className="h-3 w-3" /> Delete
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Deliveries Tab */}
          {activeTab === 'deliveries' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Truck className="h-4 w-4 text-[#286344]" />
                  Route Runs & Rider Dispatch ({routeRuns.length})
                </h2>
                <Button onClick={openAddRun} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Route Run
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">Run No</th>
                      <th className="py-2 pr-4">Route</th>
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Rider</th>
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
                        <td className="py-2.5 pr-4"><StatusChip label={run.state} tone="green" /></td>
                        <td className="flex gap-1.5 py-2">
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditRun(run)}>
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/deliveries?id=${run.id}`, run.runNo)}>
                            <Trash2 className="h-3 w-3" /> Delete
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
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-bold">
                    <CreditCard className="h-4 w-4 text-[#286344]" />
                    Invoices ({finance.invoices.length})
                  </h2>
                  <div className="flex gap-2">
                    <Button onClick={openAddInvoice} className="min-h-[36px] px-3 py-1 text-xs">
                      <Plus className="h-3.5 w-3.5" /> Add Invoice
                    </Button>
                    <Button variant="secondary" onClick={openAddJournal} className="min-h-[36px] px-3 py-1 text-xs">
                      <Plus className="h-3.5 w-3.5" /> Post Journal
                    </Button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                        <th className="py-2 pr-4">Invoice No</th>
                        <th className="py-2 pr-4">Customer</th>
                        <th className="py-2 pr-4">Total</th>
                        <th className="py-2 pr-4">State</th>
                        <th className="py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {finance.invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-[#286344]/6">
                          <td className="py-2.5 pr-4 font-mono font-semibold">{inv.invoiceNo}</td>
                          <td className="py-2.5 pr-4">{inv.customerName}</td>
                          <td className="tabular-nums py-2.5 pr-4 font-bold text-[#286344]">
                            {formatInrPaise(inv.totalPaise, locale)}
                          </td>
                          <td className="py-2.5 pr-4"><StatusChip label={inv.state} tone={inv.state === 'VOID' ? 'red' : 'green'} /></td>
                          <td className="flex gap-1.5 py-2">
                            <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditInvoice(inv)}>
                              <Pencil className="h-3 w-3" /> Edit
                            </Button>
                            <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/finance?id=${inv.id}&kind=invoice`, inv.invoiceNo)}>
                              <Trash2 className="h-3 w-3" /> Void
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#286344]">
                  Double-Entry Journals ({finance.journals.length})
                </h3>
                <ul className="space-y-2 text-xs">
                  {finance.journals.map((j) => (
                    <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7FAF4] p-3">
                      <span>
                        <strong className="font-mono">{j.journalNo}</strong> — {j.description}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusChip label={j.status} tone={j.status === 'REVERSED' ? 'amber' : 'green'} />
                        {j.status !== 'REVERSED' && (
                          <Button variant="outline" className="min-h-[30px] px-2.5 py-0.5 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/finance?id=${j.id}&kind=journal`, j.journalNo)}>
                            Reverse
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* Marketing Tab */}
          {activeTab === 'marketing' && (
            <section className="space-y-4 rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Megaphone className="h-4 w-4 text-[#286344]" />
                  Coupons & Campaigns ({coupons.length})
                </h2>
                <Button onClick={openAddCoupon} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Coupon
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {coupons.map((c) => (
                  <div key={c.id} className="flex flex-col justify-between rounded-2xl border border-[#286344]/12 bg-[#F7FAF4] p-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-[#286344]">{c.code}</span>
                        <StatusChip label={c.active ? 'ACTIVE' : 'INACTIVE'} tone={c.active ? 'green' : 'amber'} />
                      </div>
                      <div className="mt-1 text-xs font-semibold">
                        {c.type === 'PERCENT' ? `${c.value}% OFF` : formatInrPaise(String(c.value), locale)}
                      </div>
                    </div>
                    <div className="mt-3 flex gap-1.5 border-t border-[#286344]/10 pt-2.5">
                      <Button variant="outline" className="min-h-[32px] flex-1 px-2 py-1 text-[11px]" onClick={() => openEditCoupon(c)}>
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                      <Button variant="outline" className="min-h-[32px] flex-1 px-2 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/marketing?id=${c.id}`, c.code)}>
                        <Trash2 className="h-3 w-3" /> Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Support Tab */}
          {activeTab === 'support' && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <HeadphonesIcon className="h-4 w-4 text-[#286344]" />
                  Customer Support Tickets ({tickets.length})
                </h2>
                <Button onClick={openAddTicket} className="min-h-[38px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Ticket
                </Button>
              </div>
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-4 text-xs">
                    <div>
                      <div className="font-bold text-[#20352B]">{t.subject}</div>
                      <div className="mt-1 text-[#20352B]/70">
                        {t.customerName} · {t.category} · Priority {t.priority}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusChip label={t.status} tone={t.status === 'RESOLVED' ? 'green' : 'amber'} />
                      <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditTicket(t)}>
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                      <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/support?id=${t.id}`, t.subject)}>
                        <Trash2 className="h-3 w-3" /> Delete
                      </Button>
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
                    <Button onClick={openAddUser} className="min-h-[38px] px-3 py-1 text-xs">
                      <Plus className="h-3.5 w-3.5" /> Add Staff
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
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Actions</th>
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
                        <td className="py-2.5 pr-4"><StatusChip label={u.status} tone={u.status === 'ACTIVE' ? 'green' : 'amber'} /></td>
                        <td className="flex gap-1.5 py-2">
                          {user.permissions.includes('users.write') && (
                            <>
                              <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px]" onClick={() => openEditUser(u)}>
                                <Pencil className="h-3 w-3" /> Edit
                              </Button>
                              {u.id !== user.id && (
                                <Button variant="outline" className="min-h-[32px] px-2.5 py-1 text-[11px] text-red-700" onClick={() => handleDelete(`/api/v1/admin/users?id=${u.id}`, u.email ?? u.phoneE164)}>
                                  <Trash2 className="h-3 w-3" /> Delete
                                </Button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Settings Tab */}
          {activeTab === 'settings' && (
            <section className="space-y-6">
              {settings && (
                <form onSubmit={handleSaveSettings} className="space-y-4 rounded-3xl border border-[#286344]/12 bg-white p-6 shadow-2xs">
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
                      <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm" required />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>Default Cutoff (IST HH:MM)</span>
                      <input value={cutoffLocal} onChange={(e) => setCutoffLocal(e.target.value)} pattern="\d{2}:\d{2}" className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm" required />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>Default Delivery Window</span>
                      <input value={deliveryWindow} onChange={(e) => setDeliveryWindow(e.target.value)} className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm" required />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>Audit Reason</span>
                      <input value={settingsReason} onChange={(e) => setSettingsReason(e.target.value)} className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm" required />
                    </label>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={creditApprovedOnly} onChange={(e) => setCreditApprovedOnly(e.target.checked)} className="h-4 w-4 accent-[#286344]" />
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

          {/* Audit Logs */}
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
                    <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7FAF4] px-4 py-2.5">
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

      {/* Unified Add / Edit Modal */}
      {modal && (
        <AdminCrudModal
          open={true}
          title={modal.title}
          submitLabel={modal.submitLabel}
          fields={modal.fields}
          initialValues={modal.initialValues}
          error={modalError}
          busy={modalBusy}
          onClose={() => {
            setModal(null);
            setModalError(null);
          }}
          onSubmit={modal.onSubmit}
        />
      )}
    </div>
  );
}
