import { useMemo } from 'react'
import { EmptyState } from '../components/common/EmptyState'
import { MetricBar } from '../components/common/MetricBar'
import { MetricSparkline } from '../components/common/MetricSparkline'
import { StatusBadge } from '../components/common/StatusBadge'
import {
  formatPercent,
  formatRelativeTime,
  formatTimestamp,
  getServerName,
} from '../utils/formatters'

function KpiCard({ label, value, detail, tone = 'default' }) {
  const valueTone =
    tone === 'alert'
      ? 'text-red-400'
      : tone === 'ok'
        ? 'text-emerald-400'
        : 'text-fg'

  return (
    <div className="rounded-sm border border-line bg-surface p-4">
      <div className="text-[11px] font-medium text-fg-secondary">
        {label}
      </div>
      <div className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${valueTone}`}>
        {value}
      </div>
      <div className="mt-1 font-mono text-[11px] text-fg-muted">
        {detail}
      </div>
    </div>
  )
}

export function OverviewPage({
  servers,
  metrics,
  logs,
  incidents,
  selectedServerId,
  onNavigate,
  onSelectServer,
}) {
  const latestByServer = useMemo(() => {
    const map = new Map()
    for (const sample of metrics) {
      if (!map.has(sample.serverId)) {
        map.set(sample.serverId, sample)
      }
    }
    return map
  }, [metrics])

  const visibleServers = useMemo(() => {
    if (selectedServerId === 'all') return servers
    return servers.filter((s) => s.id === selectedServerId)
  }, [servers, selectedServerId])

  const onlineCount = visibleServers.filter((s) => s.online).length

  const fleetAverages = useMemo(() => {
    const activeSamples = visibleServers
      .map((s) => latestByServer.get(s.id))
      .filter(Boolean)

    if (activeSamples.length === 0) {
      return { cpu: null, ram: null, space: null }
    }

    const sum = activeSamples.reduce(
      (acc, s) => ({
        cpu: acc.cpu + s.cpu,
        ram: acc.ram + s.ram,
        space: acc.space + s.space,
      }),
      { cpu: 0, ram: 0, space: 0 },
    )

    return {
      cpu: sum.cpu / activeSamples.length,
      ram: sum.ram / activeSamples.length,
      space: sum.space / activeSamples.length,
    }
  }, [visibleServers, latestByServer])

  const recentIncidents = incidents.slice(0, 6)
  const recentLogs = logs.slice(0, 8)
  const openIncidentCount = incidents.filter((i) => i.status !== 'solved').length
  const errorLogCount = logs.filter((l) =>
    ['ERROR', 'ERR', 'CRITICAL', 'CRIT', 'FATAL'].includes(l.severity),
  ).length

  return (
    <div className="space-y-6">
      <section aria-label="Fleet summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Hosts Online"
          value={`${onlineCount} / ${visibleServers.length}`}
          detail={
            selectedServerId === 'all'
              ? `${latestByServer.size} reporting metrics`
              : 'Filtered to single host'
          }
          tone={visibleServers.length > 0 && onlineCount === visibleServers.length ? 'ok' : 'default'}
        />
        <KpiCard
          label="Mean CPU Load"
          value={fleetAverages.cpu !== null ? formatPercent(fleetAverages.cpu) : '—'}
          detail={`${metrics.length} samples loaded`}
        />
        <KpiCard
          label="Mean Memory"
          value={fleetAverages.ram !== null ? formatPercent(fleetAverages.ram) : '—'}
          detail={
            fleetAverages.space !== null
              ? `Disk avg ${formatPercent(fleetAverages.space)}`
              : 'No disk samples yet'
          }
        />
        <KpiCard
          label="Open Incidents"
          value={openIncidentCount}
          detail={`${incidents.length} total · ${errorLogCount} error logs`}
          tone={openIncidentCount > 0 ? 'alert' : 'ok'}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <MetricSparkline
          title="CPU Utilization"
          samples={metrics.slice(0, 40)}
          valueKey="cpu"
          threshold={85}
        />
        <MetricSparkline
          title="Memory Utilization"
          samples={metrics.slice(0, 40)}
          valueKey="ram"
          threshold={90}
        />
      </div>

      <section aria-labelledby="host-matrix-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="host-matrix-heading" className="text-xs font-semibold uppercase tracking-wider text-fg-secondary">
            Host Matrix
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('servers')}
            className="font-mono text-[11px] text-fg-secondary underline-offset-4 hover:text-fg hover:underline cursor-pointer"
          >
            Manage Servers →
          </button>
        </div>

        {visibleServers.length === 0 ? (
          <EmptyState
            title="No servers registered"
            description="Register a Linux host to issue a bearer token and begin ingesting CPU, memory, disk, and journal telemetry."
            action={
              <button
                type="button"
                onClick={() => onNavigate('servers')}
                className="rounded-sm bg-zinc-100 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-white cursor-pointer"
              >
                Register First Server
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleServers.map((srv) => {
              const latest = latestByServer.get(srv.id)
              const srvOpenIncidents = incidents.filter(
                (i) => i.serverId === srv.id && i.status !== 'solved',
              ).length
              const srvLogs = logs.filter((l) => l.serverId === srv.id).length
              const lastSeen = srv.lastSeenAt || latest?.ts

              return (
                <div
                  key={srv.id}
                  className="flex flex-col justify-between rounded-sm border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectServer(srv.id)
                            onNavigate('metrics')
                          }}
                          className="truncate text-left text-sm font-semibold text-fg hover:underline cursor-pointer"
                        >
                          {srv.name}
                        </button>
                        <div className="mt-0.5 font-mono text-[11px] text-fg-muted">
                          {srv.id}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge value={srv.online ? 'ONLINE' : 'OFFLINE'} />
                        <span className="font-mono text-[10px] text-fg-muted">
                          {lastSeen ? formatRelativeTime(lastSeen) : 'no data'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3.5 space-y-3">
                      <MetricBar label="CPU" value={latest ? latest.cpu : 0} />
                      <MetricBar label="RAM" value={latest ? latest.ram : 0} />
                      <MetricBar label="Disk" value={latest ? latest.space : 0} />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3 font-mono text-[11px] text-fg-muted">
                    <span>{srvLogs} logs</span>
                    <span className={srvOpenIncidents > 0 ? 'text-red-400' : ''}>
                      {srvOpenIncidents} open incident{srvOpenIncidents === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section aria-labelledby="recent-incidents-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="recent-incidents-heading" className="text-xs font-semibold uppercase tracking-wider text-fg-secondary">
              Recent Incidents
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="font-mono text-[11px] text-fg-secondary underline-offset-4 hover:text-fg hover:underline cursor-pointer"
            >
              View All →
            </button>
          </div>

          {recentIncidents.length === 0 ? (
            <EmptyState
              title="No incidents detected"
              description="Metric and log detector rules have not emitted any incidents yet."
            />
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-sm border border-line bg-surface">
              {recentIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-surface-elevated/60"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={inc.status} />
                      <StatusBadge value={inc.severity} />
                      <span className="truncate font-mono font-medium text-fg">
                        {inc.type}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-fg-muted">
                      {getServerName(servers, inc.serverId)} ·{' '}
                      {formatTimestamp(inc.detectedAt || inc.timestamp)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('incidents')}
                    className="shrink-0 rounded border border-line bg-surface-inset px-2.5 py-1 font-mono text-[11px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg cursor-pointer"
                  >
                    Inspect
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="recent-logs-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="recent-logs-heading" className="text-xs font-semibold uppercase tracking-wider text-fg-secondary">
              Latest Journal Stream
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="font-mono text-[11px] text-fg-secondary underline-offset-4 hover:text-fg hover:underline cursor-pointer"
            >
              View Stream →
            </button>
          </div>

          {recentLogs.length === 0 ? (
            <EmptyState
              title="No journal logs ingested"
              description="Normalized journal entries posted to /v1/agents/logs will appear here."
            />
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-sm border border-line bg-surface">
              {recentLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="px-4 py-2.5 text-xs transition-colors hover:bg-surface-elevated/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge value={entry.severity} />
                      <span className="font-mono text-[11px] text-fg-secondary">
                        {entry.service || entry.source || 'system'}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-fg-muted">
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate font-mono text-[11px] text-fg">
                    {entry.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
