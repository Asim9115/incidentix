import { Menu, RefreshCw } from 'lucide-react';
import { formatRelativeTime } from '../../utils/formatters';
import { Button } from '../ui/Button';

export function TopBar({
  title,
  subtitle,
  onOpenMobileMenu,
  onRefresh,
  isRefreshing = false,
  lastRefreshedAt,
  apiStatus,
  actions = null,
}) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-zinc-800/90 bg-[#0d0d0f] px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-md border border-zinc-800 bg-[#111113] p-1.5 text-zinc-300 hover:bg-zinc-900 lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-zinc-100">{title}</h1>
          {subtitle && (
            <p className="hidden truncate text-[11px] text-zinc-500 sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {apiStatus && (
          <div
            className="hidden items-center gap-1.5 rounded border border-zinc-800 bg-[#111113] px-2 py-1 text-[11px] text-zinc-400 md:inline-flex"
            title="Backend /healthz status"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiStatus === 'connected'
                  ? 'bg-emerald-400'
                  : apiStatus === 'checking'
                    ? 'bg-zinc-500'
                    : 'bg-red-400'
              }`}
              aria-hidden="true"
            />
            <span>
              {apiStatus === 'connected'
                ? 'API connected'
                : apiStatus === 'checking'
                  ? 'Checking API'
                  : 'API unavailable'}
            </span>
          </div>
        )}

        {lastRefreshedAt && (
          <span className="hidden text-[11px] text-zinc-500 tabular-nums sm:inline">
            Synced {formatRelativeTime(lastRefreshedAt)}
          </span>
        )}

        {actions}

        {onRefresh && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh active views (r)"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        )}
      </div>
    </header>
  );
}
