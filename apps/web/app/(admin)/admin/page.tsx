'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type {
  ActorRoleCode,
  AdminUserSummary,
  AuditLogDto,
  AuthUser,
  PermissionCode,
  ProductDto,
} from '@milk/contracts';
import { formatInrPaise } from '@milk/i18n';
import { BrandMark, Button, LanguageSwitcher, StatusChip, useAppLocale } from '@/components/ui';
import {
  Activity,
  Building2,
  KeyRound,
  LogOut,
  MapPin,
  Menu,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Users,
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

const ADMIN_NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', labelKey: 'admin.sidebar.dashboard' },
  { key: 'users', labelKey: 'admin.sidebar.users', requiredPermission: 'users.read' },
  { key: 'distributors', labelKey: 'admin.sidebar.distributors', requiredPermission: 'service_areas.read' },
  { key: 'products', labelKey: 'admin.sidebar.products', requiredPermission: 'catalogue.read' },
  { key: 'customers', labelKey: 'admin.sidebar.customers', requiredPermission: 'customers.read' },
  { key: 'subscriptions', labelKey: 'admin.sidebar.subscriptions', requiredPermission: 'subscriptions.read' },
  { key: 'orders', labelKey: 'admin.sidebar.orders', requiredPermission: 'orders.read' },
  { key: 'purchases', labelKey: 'admin.sidebar.purchases', requiredPermission: 'procurement.read' },
  { key: 'qc', labelKey: 'admin.sidebar.qc', requiredPermission: 'qc.inspect' },
  { key: 'inventory', labelKey: 'admin.sidebar.inventory', requiredPermission: 'inventory.read' },
  { key: 'deliveries', labelKey: 'admin.sidebar.deliveries', requiredPermission: 'routes.read' },
  { key: 'finance', labelKey: 'admin.sidebar.finance', requiredPermission: 'finance.read' },
  { key: 'marketing', labelKey: 'admin.sidebar.marketing', requiredPermission: 'marketing.write' },
  { key: 'support', labelKey: 'admin.sidebar.support', requiredPermission: 'support.read' },
  { key: 'reports', labelKey: 'admin.sidebar.reports', requiredPermission: 'reports.read' },
  { key: 'settings', labelKey: 'admin.sidebar.settings', requiredPermission: 'org.manage' },
];

export default function AdminPortalPage() {
  const router = useRouter();
  const { locale, setLocale, tr } = useAppLocale();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceAreaRow[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [userSearch, setUserSearch] = useState('');

  // Create Staff User Modal
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newPhone, setNewPhone] = useState('+919000000222');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('PilotDev!2026');
  const [newRoleCode, setNewRoleCode] = useState<ActorRoleCode>('WAREHOUSE_STAFF');
  const [newReason, setNewReason] = useState('Staff onboarding');
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  async function loadAdminData(me: AuthUser, loc: typeof locale) {
    if (me.permissions.includes('users.read')) {
      fetch('/api/v1/admin/users', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.data && setUsers(d.data));
      fetch('/api/v1/admin/roles', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.data && setRoles(d.data));
    }
    if (me.permissions.includes('service_areas.read')) {
      fetch('/api/v1/admin/service-areas', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.data && setServiceAreas(d.data));
    }
    if (me.permissions.includes('catalogue.read')) {
      fetch(`/api/v1/products?locale=${loc}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.data && setProducts(d.data));
    }
    if (me.permissions.includes('audit.read')) {
      fetch('/api/v1/admin/audit-logs', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.data && setAuditLogs(d.data));
    }
  }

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
        await loadAdminData(me, locale);
      })
      .finally(() => setLoading(false));
  }, [router, locale]);

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    router.replace('/admin/login');
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormBusy(true);
    try {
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
          reason: newReason,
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
        if (user) await loadAdminData(user, locale);
      }
    } catch {
      setFormError(tr('error.generic'));
    } finally {
      setFormBusy(false);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.phoneE164.toLowerCase().includes(q) ||
        (u.email?.toLowerCase().includes(q) ?? false) ||
        u.roles.some((r) => r.roleCode.toLowerCase().includes(q) || r.roleName.toLowerCase().includes(q))
    );
  }, [users, userSearch]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7FAF4] text-sm font-semibold text-[#286344]">
        Loading operations portal...
      </div>
    );
  }

  if (!user) return null;

  const visibleNav = ADMIN_NAV_ITEMS.filter(
    (item) => !item.requiredPermission || user.permissions.includes(item.requiredPermission)
  );
  const canCreateUsers =
    user.permissions.includes('users.write') && user.permissions.includes('roles.assign');

  const sidebarContent = (
    <>
      <div className="mb-6 flex items-center gap-2.5 px-2">
        <BrandMark />
        <div>
          <div className="text-sm font-bold text-[#286344]">{tr('nav.admin')}</div>
          <div className="text-[11px] font-medium text-[#20352B]/65">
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
                : 'text-[#20352B]/85 hover:bg-[#8DBF67]/15 hover:text-[#286344]'
            }`}
          >
            {tr(item.labelKey)}
          </button>
        ))}
      </nav>

      <div className="mt-4 border-t border-[#286344]/10 pt-4">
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
    <div className="flex min-h-screen bg-[#F7FAF4] text-[#20352B]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#286344]/12 bg-white p-4 md:flex">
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
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#286344]/12 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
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
                {user.roles.map((r) => `${r.roleCode}${r.hubName ? ` · ${r.hubName}` : ''}`).join(' | ')}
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#286344]/12 bg-white px-4 py-3 text-xs font-medium text-[#286344]">
            <span>{tr('admin.phaseNotice')}</span>
            <div className="flex gap-2">
              {canCreateUsers && (
                <Button onClick={() => setShowCreateUser(true)} className="min-h-[36px] px-3 py-1 text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  Add Staff User
                </Button>
              )}
            </div>
          </div>

          {/* KPI Summary Strip */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                <span>Role Scope</span>
                <ShieldCheck className="h-4 w-4 text-[#286344]" />
              </div>
              <div className="mt-2 truncate text-base font-bold text-[#286344]">
                {user.roles.map((r) => r.roleCode).join(', ')}
              </div>
            </div>
            <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                <span>Org Users</span>
                <Users className="h-4 w-4 text-[#286344]" />
              </div>
              <div className="tabular-nums mt-2 text-2xl font-extrabold text-[#20352B]">
                {users.length}
              </div>
            </div>
            <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                <span>Pilot Zones</span>
                <MapPin className="h-4 w-4 text-[#286344]" />
              </div>
              <div className="tabular-nums mt-2 text-2xl font-extrabold text-[#20352B]">
                {serviceAreas.length}
              </div>
            </div>
            <div className="rounded-2xl border border-[#286344]/10 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#20352B]/65">
                <span>Seeded SKUs</span>
                <Package className="h-4 w-4 text-[#286344]" />
              </div>
              <div className="tabular-nums mt-2 text-2xl font-extrabold text-[#20352B]">
                {products.length}
              </div>
            </div>
          </section>

          {/* Users & Roles */}
          {(activeTab === 'dashboard' || activeTab === 'users') && users.length > 0 && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#20352B]">
                  <Users className="h-4 w-4 text-[#286344]" />
                  {tr('admin.sidebar.users')} ({filteredUsers.length})
                </h2>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#20352B]/45" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter phone, email, role..."
                    className="min-h-[38px] w-full rounded-xl border border-[#286344]/20 pr-3 pl-8 text-xs outline-none focus:border-[#286344]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2.5 pr-4">Phone</th>
                      <th className="py-2.5 pr-4">Email</th>
                      <th className="py-2.5 pr-4">Roles / Hub Scope</th>
                      <th className="py-2.5 pr-4">Locale</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="border-b border-[#286344]/6 hover:bg-[#F7FAF4]/70">
                        <td className="py-2.5 pr-4 font-mono font-medium">{u.phoneE164}</td>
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
                        <td className="py-2.5 pr-4 uppercase">{u.locale}</td>
                        <td className="py-2.5">
                          <StatusChip label={u.status} tone={u.status === 'ACTIVE' ? 'green' : 'amber'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Role Permission Matrix */}
          {(activeTab === 'users' || activeTab === 'settings') && roles.length > 0 && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#20352B]">
                <KeyRound className="h-4 w-4 text-[#286344]" />
                RBAC Role Matrix ({roles.length} actors)
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {roles.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-[#286344]/10 bg-[#F7FAF4] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#286344]">{r.name}</div>
                      <StatusChip label={`${r.permissions.length} perms`} tone="neutral" />
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#20352B]/60">{r.code}</div>
                    {r.description && (
                      <p className="mt-2 text-[11px] leading-relaxed text-[#20352B]/75">{r.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Service Areas & Hubs */}
          {(activeTab === 'dashboard' || activeTab === 'distributors') && serviceAreas.length > 0 && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#20352B]">
                <Building2 className="h-4 w-4 text-[#286344]" />
                Chennai Pilot Hubs & Service Areas
              </h2>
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

          {/* Localized Catalogue View */}
          {activeTab === 'products' && products.length > 0 && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#20352B]">
                <Package className="h-4 w-4 text-[#286344]" />
                {tr('admin.sidebar.products')} ({products.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/12 text-[#20352B]/60">
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">Name ({locale})</th>
                      <th className="py-2 pr-4">Pack</th>
                      <th className="py-2">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p) => {
                      const v = p.variants[0];
                      return (
                        <tr key={p.id} className="border-b border-[#286344]/6">
                          <td className="py-2.5 pr-4 font-mono">{v?.sku ?? '—'}</td>
                          <td className="py-2.5 pr-4 font-semibold">{p.name}</td>
                          <td className="py-2.5 pr-4">{v ? `${v.packSize} ${v.unit}` : '—'}</td>
                          <td className="tabular-nums py-2.5 font-bold text-[#286344]">
                            {v?.pricePaise ? formatInrPaise(v.pricePaise, locale) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Audit Logs */}
          {(activeTab === 'dashboard' || activeTab === 'settings') && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-5 shadow-2xs">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#20352B]">
                <Activity className="h-4 w-4 text-[#286344]" />
                Recent Audit Events
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#20352B]/65">
                  No audit events recorded yet or insufficient permission (`audit.read`).
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {auditLogs.map((log) => (
                    <li
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7FAF4] px-4 py-3"
                    >
                      <div>
                        <span className="font-bold text-[#286344]">{log.action}</span>{' '}
                        <span className="text-[#20352B]/75">
                          on <code>{log.entityType}:{log.entityId}</code>
                        </span>
                        {log.reason && <span className="text-[#20352B]/65"> — {log.reason}</span>}
                      </div>
                      <span className="font-mono text-[10px] text-[#20352B]/55">{log.at}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Future Phase Placeholder Notice for Phase 2-7 tabs */}
          {!['dashboard', 'users', 'distributors', 'products', 'settings'].includes(activeTab) && (
            <section className="rounded-3xl border border-[#286344]/12 bg-white p-8 text-center">
              <div className="mx-auto max-w-md space-y-2">
                <StatusChip label="Scheduled in Phase 2–7" tone="amber" />
                <h2 className="text-lg font-bold text-[#20352B]">
                  {tr(`admin.sidebar.${activeTab}`)}
                </h2>
                <p className="text-xs leading-relaxed text-[#20352B]/70">
                  Phase 1 establishes the RBAC-gated shell, schema, and identity foundation. Operational workflows for this module unlock in the subsequent approved phase.
                </p>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Create Staff User Modal */}
      {showCreateUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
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
              <label className="block space-y-1 text-xs font-semibold">
                <span>Full Name</span>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span>Phone (E.164)</span>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span>Email (optional)</span>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span>Role</span>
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
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span>Initial Password</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                  minLength={8}
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span>Audit Reason</span>
                <input
                  type="text"
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm"
                  required
                />
              </label>
              {formError && <p className="text-xs font-semibold text-red-700">{formError}</p>}
              <Button type="submit" disabled={formBusy} className="w-full">
                {formBusy ? 'Saving...' : 'Create & Audit'}
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
