'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { AdminUserSummary, AuditLogDto, AuthUser, PermissionCode } from '@milk/contracts';
import { BrandMark, Button, LanguageSwitcher, useAppLocale } from '@/components/ui';

interface NavItem {
  key: string;
  labelKey: string;
  requiredPermission?: PermissionCode;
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
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);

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

        if (me.permissions.includes('users.read')) {
          fetch('/api/v1/admin/users', { credentials: 'include' })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => d?.data && setUsers(d.data));
        }
        if (me.permissions.includes('audit.read')) {
          fetch('/api/v1/admin/audit-logs', { credentials: 'include' })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => d?.data && setAuditLogs(d.data));
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    router.replace('/admin/login');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7FAF4] text-sm font-semibold">
        Loading portal...
      </div>
    );
  }

  if (!user) return null;

  const visibleNav = ADMIN_NAV_ITEMS.filter(
    (item) => !item.requiredPermission || user.permissions.includes(item.requiredPermission)
  );

  return (
    <div className="flex min-h-screen bg-[#F7FAF4] text-[#20352B]">
      {/* Role-scoped Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#286344]/15 bg-white p-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <BrandMark />
          <div>
            <div className="text-sm font-bold text-[#286344]">{tr('nav.admin')}</div>
            <div className="text-[11px] text-[#20352B]/65">
              {user.roles.map((r) => r.roleName).join(', ')}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {visibleNav.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                activeTab === item.key
                  ? 'bg-[#286344] text-white'
                  : 'text-[#20352B] hover:bg-[#8DBF67]/15'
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
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#286344]/15 bg-white px-6 py-3">
          <div>
            <div className="text-sm font-bold text-[#20352B]">
              {user.name ?? user.email ?? user.phoneE164}
            </div>
            <div className="text-xs text-[#20352B]/65">
              Permissions granted: {user.permissions.length}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher locale={locale} onChange={setLocale} />
            <Button variant="outline" onClick={handleLogout} className="min-h-[38px] px-3 py-1 text-xs">
              {tr('action.logout')}
            </Button>
          </div>
        </header>

        <main className="flex-1 space-y-6 p-6">
          <div className="rounded-2xl border border-[#286344]/15 bg-white p-4 text-xs font-medium text-[#286344]">
            {tr('admin.phaseNotice')}
          </div>

          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#286344]/10 bg-white p-5">
              <div className="text-xs text-[#20352B]/65">Active Role Scope</div>
              <div className="mt-1 text-base font-bold text-[#286344]">
                {user.roles.map((r) => `${r.roleCode}${r.hubName ? ` (${r.hubName})` : ''}`).join(', ')}
              </div>
            </div>
            <div className="rounded-2xl border border-[#286344]/10 bg-white p-5">
              <div className="text-xs text-[#20352B]/65">Visible Modules</div>
              <div className="mt-1 text-2xl font-bold text-[#286344]">{visibleNav.length}</div>
            </div>
            <div className="rounded-2xl border border-[#286344]/10 bg-white p-5">
              <div className="text-xs text-[#20352B]/65">Org Users Loaded</div>
              <div className="mt-1 text-2xl font-bold text-[#286344]">{users.length}</div>
            </div>
          </section>

          {users.length > 0 && (
            <section className="rounded-2xl border border-[#286344]/15 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#20352B]">{tr('admin.sidebar.users')}</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#286344]/10 text-[#20352B]/65">
                      <th className="py-2 pr-4">Phone</th>
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2 pr-4">Roles / Hub Scope</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-b border-[#286344]/5">
                        <td className="py-2 pr-4 font-mono">{u.phoneE164}</td>
                        <td className="py-2 pr-4">{u.email ?? '—'}</td>
                        <td className="py-2 pr-4">
                          {u.roles
                            .map((r) => `${r.roleCode}${r.hubName ? ` @ ${r.hubName}` : ''}`)
                            .join(', ')}
                        </td>
                        <td className="py-2">
                          <span className="rounded-full bg-[#8DBF67]/25 px-2 py-0.5 text-[11px] font-semibold">
                            {u.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {auditLogs.length > 0 && (
            <section className="rounded-2xl border border-[#286344]/15 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#20352B]">Recent Audit Events</h2>
              <ul className="space-y-2 text-xs">
                {auditLogs.map((log) => (
                  <li key={log.id} className="rounded-xl bg-[#F7FAF4] p-3">
                    <span className="font-bold">{log.action}</span> on{' '}
                    <code>
                      {log.entityType}:{log.entityId}
                    </code>{' '}
                    — {log.reason ?? 'no reason'} ({log.at})
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
