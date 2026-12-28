import { formatShortTime } from '../../utils/formatters'

const POLL_OPTIONS = [
  { label: 'Manual', value: 0 },
  { label: '5s', value: 5000 },
  { label: '15s', value: 15000 },
  { label: '30s', value: 30000 },
]

const LIMIT_OPTIONS = [100, 200, 500]

const TAB_TITLES = {
  overview: {
    title: 'System Overview',
    subtitle: 'Fleet health, utilization trends, and recent activity',
  },
  servers: {
    title: 'Servers',
    subtitle: 'Host inventory, connectivity status, and registration',
  },
  metrics: {
    title: 'Metrics',
    subtitle: 'CPU, memory, and disk utilization samples',
  },
  logs: {
    title: 'Journal Logs',
    subtitle: 'Normalized application and systemd journal entries',
  },
  incidents: {
    title: 'Incidents',
    subtitle: 'Active and resolved anomalies with evidence payloads',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Account profile and private Discord alert delivery',
  },
  admin: {
    title: 'Admin Panel',
    subtitle: 'All users, fleet inventory, incidents, and database maintenance',
  },
}

export function TopBar({
  activeTab,
  servers,
  selectedServerId,
  onSelectServer,
  pollIntervalMs,
  onChangePollInterval,
  queryLimit,
  onChangeQueryLimit,
  onRefresh,
  isFetching,
  lastUpdatedAt,
}) {
  const meta = TAB_TITLES[activeTab] || TAB_TITLES.overview
  const showLimit = activeTab === 'metrics' || activeTab === 'logs' || activeTab === 'incidents'

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-surface/60 px-6 py-3.5">
      <div>
        <h1 className="text-base font-semibold tracking-tight text-fg">
          {meta.title}
        </h1>
        <p className="mt-0.5 text-xs text-fg-secondary">{meta.subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center overflow-hidden rounded-sm border border-line bg-surface-inset">
          <label
            htmlFor="topbar-host-select"
            className="border-r border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted"
          >
            Host
          </label>
          <select
            id="topbar-host-select"
            value={selectedServerId}
            onChange={(e) => onSelectServer(e.target.value)}
            className="bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:outline-none cursor-pointer"
          >
            <option value="all">All Servers ({servers.length})</option>
            {servers.map((srv) => (
              <option key={srv.id} value={srv.id}>
                {srv.name}
              </option>
            ))}
          </select>
        </div>

        {showLimit ? (
          <div className="flex items-center overflow-hidden rounded-sm border border-line bg-surface-inset">
            <label
              htmlFor="topbar-limit-select"
              className="border-r border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted"
            >
              Rows
            </label>
            <select
              id="topbar-limit-select"
              value={queryLimit}
              onChange={(e) => onChangeQueryLimit(Number(e.target.value))}
              className="bg-surface-inset px-2.5 py-1.5 font-mono text-xs tabular-nums text-fg focus:outline-none cursor-pointer"
            >
              {LIMIT_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex items-center overflow-hidden rounded-sm border border-line bg-surface-inset">
          <label
            htmlFor="topbar-poll-select"
            className="border-r border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted"
          >
            Poll
          </label>
          <select
            id="topbar-poll-select"
            value={pollIntervalMs}
            onChange={(e) => onChangePollInterval(Number(e.target.value))}
            className="bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:outline-none cursor-pointer"
          >
            {POLL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isFetching}
          className="rounded-sm border border-line-strong bg-surface-elevated px-3 py-1.5 font-mono text-xs font-medium text-fg transition-colors hover:border-zinc-500 hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
        >
          {isFetching ? 'Syncing…' : 'Refresh'}
        </button>

        {lastUpdatedAt ? (
          <span
            aria-label={`Last updated ${formatShortTime(lastUpdatedAt)} UTC`}
            className="hidden font-mono text-[11px] tabular-nums text-fg-muted sm:inline"
          >
            {formatShortTime(lastUpdatedAt)}Z
          </span>
        ) : null}
      </div>
    </header>
  )
}
