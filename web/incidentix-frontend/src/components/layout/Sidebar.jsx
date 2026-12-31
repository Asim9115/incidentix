import {
  Activity,
  AlertOctagon,
  FileText,
  LayoutDashboard,
  LogOut,
  Server,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { StatusBadge } from '../ui/StatusBadge';

export function Sidebar({
  activeRoute,
  onNavigate,
  user,
  openIncidentsCount = 0,
  onLogout,
  isLoggingOut = false,
  mobileOpen = false,
  onCloseMobile,
}) {
  const navItems = [
    { id: 'dashboard', path: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'servers', path: '/servers', label: 'Servers', icon: Server },
    { id: 'metrics', path: '/metrics', label: 'Metrics', icon: Activity },
    { id: 'logs', path: '/logs', label: 'Logs', icon: FileText },
    {
      id: 'incidents',
      path: '/incidents',
      label: 'Incidents',
      icon: AlertOctagon,
      badge: openIncidentsCount > 0 ? openIncidentsCount : null,
    },
    { id: 'settings', path: '/settings', label: 'Settings', icon: Settings },
  ];

  if (user?.role === 'admin') {
    navItems.push({
      id: 'admin',
      path: '/admin',
      label: 'Admin',
      icon: Shield,
    });
  }

  const isActive = (itemId) => {
    if (itemId === 'servers' && activeRoute === 'server-detail') return true;
    if (itemId === 'incidents' && activeRoute === 'incident-detail') return true;
    return activeRoute === itemId;
  };

  const handleNav = (path) => {
    onNavigate(path);
    onCloseMobile?.();
  };

  const content = (
    <div className="flex h-full w-60 flex-col border-r border-zinc-800/90 bg-[#0d0d0f]">
      <div className="flex h-14 items-center justify-between border-b border-zinc-800/90 px-4">
        <button
          type="button"
          onClick={() => handleNav('/dashboard')}
          className="text-left focus:outline-none cursor-pointer"
        >
          <BrandLogo size={20} subtitle="Ops Console" />
        </button>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label="Primary console navigation" className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.path)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-zinc-800/80 text-zinc-100'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-zinc-100' : 'text-zinc-500'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </span>
              {item.badge !== null && item.badge !== undefined && (
                <span className="rounded bg-red-950/80 border border-red-900/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-300 tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-zinc-800/90 p-3">
        <div className="rounded-md border border-zinc-800/80 bg-[#111113] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-zinc-200">
              {user?.name || user?.email || 'Operator'}
            </span>
            {user?.role && <StatusBadge value={user.role} />}
          </div>
          {user?.email && user?.name && (
            <p className="mt-0.5 truncate text-[11px] text-zinc-500">{user.email}</p>
          )}
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 disabled:opacity-50 cursor-pointer"
          >
            <LogOut className="h-3 w-3" aria-hidden="true" />
            <span>{isLoggingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden h-screen shrink-0 lg:block">{content}</aside>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-black/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{content}</div>
        </div>
      )}
    </>
  );
}
