const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', code: '01' },
  { id: 'servers', label: 'Servers', code: '02' },
  { id: 'metrics', label: 'Metrics', code: '03' },
  { id: 'logs', label: 'Logs', code: '04' },
  { id: 'incidents', label: 'Incidents', code: '05' },
  { id: 'settings', label: 'Settings', code: '06' },
  { id: 'admin', label: 'Admin', code: '07', adminOnly: true },
]

export function Sidebar({
  activeTab,
  onSelectTab,
  counts,
  openIncidentCount = 0,
  apiConnected,
  isFetching,
  user,
  onSignOut,
}) {
  return (
    <aside
      aria-label="Primary navigation"
      className="flex w-full shrink-0 flex-col border-b border-line bg-surface lg:w-60 lg:border-b-0 lg:border-r"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-xs bg-zinc-100 font-mono text-[11px] font-bold text-zinc-950"
          >
            IX
          </div>
          <div>
            <div className="text-xs font-semibold tracking-wider text-fg uppercase">
              Incidentix
            </div>
            <div className="font-mono text-[10px] tracking-wide text-fg-muted">
              Ops Console
            </div>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-xs border border-line bg-surface-inset px-1.5 py-0.5 font-mono text-[10px] lg:hidden ${
            apiConnected ? 'text-zinc-200' : 'text-red-400'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              apiConnected ? 'bg-emerald-500' : 'bg-red-500'
            }`}
          />
          {apiConnected ? 'LIVE' : 'DOWN'}
        </span>
      </div>

      <nav aria-label="Sections" className="flex flex-row gap-1 overflow-x-auto p-2.5 lg:flex-1 lg:flex-col">
        {NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'admin').map((item) => {
          const isActive = activeTab === item.id
          const count = counts[item.id]
          const hasAlert = item.id === 'incidents' && openIncidentCount > 0

          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`group flex shrink-0 items-center justify-between rounded-sm border px-3 py-2 text-left transition-colors cursor-pointer ${
                isActive
                  ? 'border-zinc-700 bg-zinc-800/80 text-zinc-50'
                  : 'border-transparent bg-transparent text-fg-secondary hover:bg-surface-elevated/60 hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`font-mono text-[10px] ${
                    isActive ? 'text-zinc-200' : 'text-fg-muted group-hover:text-fg-secondary'
                  }`}
                >
                  {item.code}
                </span>
                <span className="text-xs font-medium">{item.label}</span>
              </div>
              {hasAlert ? (
                <span
                  title={`${openIncidentCount} open incident${openIncidentCount === 1 ? '' : 's'}`}
                  className="rounded-xs border border-red-900/70 bg-red-950/60 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-red-300"
                >
                  {openIncidentCount} open
                </span>
              ) : typeof count === 'number' ? (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? 'text-fg-secondary' : 'text-fg-muted'
                  }`}
                >
                  {count}
                </span>
              ) : null}
            </button>
          )
        })}
      </nav>

      <div className="hidden border-t border-line px-4 py-3.5 lg:block">
        <div className="flex items-center justify-between font-mono text-[11px]">
          <span className="text-fg-muted">API Gateway</span>
          <span
            role="status"
            aria-live="polite"
            className={`flex items-center gap-1.5 font-medium ${
              apiConnected ? 'text-zinc-200' : 'text-red-400'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 rounded-full ${
                apiConnected
                  ? isFetching
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-emerald-500'
                  : 'bg-red-500'
              }`}
            />
            {apiConnected ? 'ONLINE' : 'OFFLINE'}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-fg-muted">
          <span>Press</span>
          <span>
            <kbd className="rounded border border-line bg-surface-inset px-1 py-0.5 text-fg-secondary">r</kbd> sync ·{' '}
            <kbd className="rounded border border-line bg-surface-inset px-1 py-0.5 text-fg-secondary">/</kbd> search
          </span>
        </div>
        {user ? (
          <div className="mt-3 border-t border-line pt-2.5">
            <div className="truncate font-mono text-[11px] text-fg">{user.name || user.email}</div>
            <div className="truncate font-mono text-[10px] text-fg-muted">{user.email}</div>
          </div>
        ) : null}
        {onSignOut ? (
          <button
            type="button"
            onClick={onSignOut}
            className="mt-2.5 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-[11px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg cursor-pointer"
          >
            Sign Out
          </button>
        ) : null}
      </div>
    </aside>
  )
}
