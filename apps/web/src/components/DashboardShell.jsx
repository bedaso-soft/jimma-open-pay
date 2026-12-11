import { useState } from 'react';
import { useAuth } from '../context/useAuth.js';

const NAV_ITEMS = [
  { path: '/', label: 'Overview' },
  { path: '/payment-requests', label: 'Payment Requests & QR' },
  { path: '/transactions', label: 'Transactions & Receipts' },
  { path: '/providers', label: 'Providers' },
  { path: '/workspaces', label: 'Workspaces & Team' },
  { path: '/reconciliation', label: 'Reconciliation' },
  { path: '/settings', label: 'Settings' },
];

export const DashboardShell = ({
  pathname,
  navigate,
  workspaces = [],
  selectedScope,
  onChangeScope,
  children,
}) => {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (path) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } fixed inset-y-0 left-0 z-40 w-68 border-r border-slate-200 bg-slate-950 text-slate-100 lg:static lg:block lg:shrink-0`}
      >
        <div className="flex h-full flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleNav('/')}
                className="flex items-center gap-2.5 text-left"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-sm font-bold text-slate-950">
                  JOP
                </div>
                <div>
                  <p className="text-sm font-semibold tracking-tight text-white">
                    Jimma Open Pay
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Collection & Reconciliation
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
              >
                Close
              </button>
            </div>

            {/* Scope Selector */}
            <div className="mt-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active Scope
              </label>
              <select
                value={selectedScope}
                onChange={(e) => onChangeScope(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
              >
                <option value="all">All Accessible Accounts</option>
                <option value="personal">Personal Account</option>
                {workspaces.map((entry) => (
                  <option
                    key={entry.workspace.id}
                    value={`workspace:${entry.workspace.id}`}
                  >
                    {entry.workspace.name} ({entry.membership.role})
                  </option>
                ))}
              </select>
            </div>

            <nav className="mt-6 space-y-1">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.path;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNav(item.path)}
                    className={`flex w-full items-center rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                        : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-8 border-t border-slate-800 pt-4">
            <div className="mb-3">
              <p className="truncate text-sm font-medium text-white">
                {user?.fullName}
              </p>
              <p className="truncate text-xs text-slate-400">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 lg:hidden"
            >
              Menu
            </button>
            <span className="text-sm font-semibold text-slate-700">
              {NAV_ITEMS.find((item) => item.path === pathname)?.label ||
                'Dashboard'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
              ETB Primary
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};
