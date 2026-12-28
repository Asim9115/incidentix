import { Fragment, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorBanner } from '../components/common/ErrorBanner'
import { StatusBadge } from '../components/common/StatusBadge'
import { useResolveIncidentMutation } from '../store/api/incidentixApi'
import {
  setIncidentSearchQuery,
  setIncidentSeverityFilter,
  setIncidentStatusFilter,
  setIncidentTypeFilter,
} from '../store/slices/consoleSlice'
import {
  formatTimestamp,
  getServerName,
  parseJsonSafe,
  truncateId,
} from '../utils/formatters'

const SEVERITIES = ['ALL', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const STATUSES = ['ALL', 'OPEN', 'SOLVED']

export function IncidentsPage({ servers, incidents }) {
  const dispatch = useDispatch()
  const {
    incidentSeverityFilter,
    incidentStatusFilter,
    incidentTypeFilter,
    incidentSearchQuery,
  } = useSelector((state) => state.console)

  const [expandedId, setExpandedId] = useState(null)
  const [copiedId, setCopiedId] = useState('')
  const [resolveIncident, { isLoading: isResolving, error: resolveError }] =
    useResolveIncidentMutation()

  const types = useMemo(() => {
    const unique = new Set()
    for (const inc of incidents) {
      if (inc.type) unique.add(inc.type)
    }
    return ['ALL', ...Array.from(unique).sort()]
  }, [incidents])

  const filteredIncidents = useMemo(() => {
    const q = incidentSearchQuery.trim().toLowerCase()
    return incidents.filter((inc) => {
      if (
        incidentSeverityFilter !== 'ALL' &&
        inc.severity !== incidentSeverityFilter
      ) {
        return false
      }
      if (
        incidentStatusFilter !== 'ALL' &&
        inc.status.toUpperCase() !== incidentStatusFilter
      ) {
        return false
      }
      if (incidentTypeFilter !== 'ALL' && inc.type !== incidentTypeFilter) {
        return false
      }
      if (q) {
        const hay = `${inc.id} ${inc.type} ${inc.severity} ${inc.status} ${JSON.stringify(inc.data || '')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [
    incidents,
    incidentSeverityFilter,
    incidentStatusFilter,
    incidentTypeFilter,
    incidentSearchQuery,
  ])

  const hasFilters =
    incidentSeverityFilter !== 'ALL' ||
    incidentStatusFilter !== 'ALL' ||
    incidentTypeFilter !== 'ALL' ||
    incidentSearchQuery.trim() !== ''

  const clearIncidentFilters = () => {
    dispatch(setIncidentSeverityFilter('ALL'))
    dispatch(setIncidentStatusFilter('ALL'))
    dispatch(setIncidentTypeFilter('ALL'))
    dispatch(setIncidentSearchQuery(''))
  }

  const handleResolve = async (id) => {
    try {
      await resolveIncident(id).unwrap()
    } catch {
      // Handled via resolveError state
    }
  }

  const copyEvidence = async (id, payload) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2))
      setCopiedId(id)
      setTimeout(() => setCopiedId(''), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-sm border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Filter incidents by status" className="flex flex-wrap items-center gap-1.5">
            {STATUSES.map((st) => {
              const active = incidentStatusFilter === st
              return (
                <button
                  key={st}
                  type="button"
                  aria-pressed={active}
                  onClick={() => dispatch(setIncidentStatusFilter(st))}
                  className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors cursor-pointer ${
                    active
                      ? 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                      : 'border-line bg-surface-inset text-fg-secondary hover:border-line-strong hover:text-fg'
                  }`}
                >
                  {st}
                </button>
              )
            })}
          </div>

          <div role="group" aria-label="Filter incidents by severity" className="flex flex-wrap items-center gap-1.5">
            {SEVERITIES.map((sev) => {
              const active = incidentSeverityFilter === sev
              return (
                <button
                  key={sev}
                  type="button"
                  aria-pressed={active}
                  onClick={() => dispatch(setIncidentSeverityFilter(sev))}
                  className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors cursor-pointer ${
                    active
                      ? 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                      : 'border-line bg-surface-inset text-fg-secondary hover:border-line-strong hover:text-fg'
                  }`}
                >
                  {sev}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="incident-type-filter" className="sr-only">
            Filter by incident rule type
          </label>
          <select
            id="incident-type-filter"
            value={incidentTypeFilter}
            onChange={(e) => dispatch(setIncidentTypeFilter(e.target.value))}
            className="rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none cursor-pointer"
          >
            {types.map((t) => (
              <option key={t} value={t}>
                {t === 'ALL' ? 'All Rule Types' : t}
              </option>
            ))}
          </select>

          <label htmlFor="incident-search-input" className="sr-only">
            Search incidents
          </label>
          <input
            id="incident-search-input"
            data-search-input="true"
            type="search"
            value={incidentSearchQuery}
            onChange={(e) => dispatch(setIncidentSearchQuery(e.target.value))}
            placeholder="Search type, ID, evidence… (/)"
            className="w-full rounded-sm border border-line bg-surface-inset px-3 py-1.5 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none sm:w-64"
          />

          {hasFilters ? (
            <button
              type="button"
              onClick={clearIncidentFilters}
              className="rounded border border-line bg-surface-elevated px-2.5 py-1.5 font-mono text-[11px] text-fg-secondary hover:text-fg cursor-pointer"
            >
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {resolveError ? <ErrorBanner error={resolveError} /> : null}

      <div className="font-mono text-[11px] text-fg-muted">
        Showing <span className="text-fg">{filteredIncidents.length}</span> of{' '}
        <span className="text-fg">{incidents.length}</span> loaded incidents
      </div>

      {filteredIncidents.length === 0 ? (
        <EmptyState
          title="No matching incidents"
          description="No incidents match the current filter criteria, or no rules have triggered yet."
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearIncidentFilters}
                className="rounded-sm border border-line-strong bg-surface-elevated px-3 py-1.5 font-mono text-xs text-fg hover:border-zinc-500 cursor-pointer"
              >
                Reset Filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-sm border border-line bg-surface">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-surface-inset font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                <th scope="col" className="px-4 py-3">Detected At</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Severity</th>
                <th scope="col" className="px-4 py-3">Rule Type</th>
                <th scope="col" className="px-4 py-3">Host</th>
                <th scope="col" className="px-4 py-3">Incident ID</th>
                <th scope="col" className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line font-mono text-xs">
              {filteredIncidents.map((inc) => {
                const isExpanded = expandedId === inc.id
                const parsedData = parseJsonSafe(inc.data)
                const isSolved = inc.status === 'solved'

                return (
                  <Fragment key={inc.id}>
                    <tr
                      className={`transition-colors ${
                        isExpanded ? 'bg-surface-elevated/80' : 'hover:bg-surface-elevated/50'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-fg-secondary">
                        {formatTimestamp(inc.detectedAt || inc.timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge value={inc.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge value={inc.severity} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-fg">
                        {inc.type}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-sans text-fg">
                        {getServerName(servers, inc.serverId)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-fg-muted">
                        {truncateId(inc.id, 16)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {!isSolved ? (
                            <button
                              type="button"
                              disabled={isResolving}
                              onClick={() => handleResolve(inc.id)}
                              className="rounded-sm border border-zinc-700 bg-surface-inset px-2.5 py-0.5 text-[11px] font-medium text-emerald-400 transition-colors hover:border-zinc-500 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                            >
                              Resolve
                            </button>
                          ) : null}
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Hide' : 'Inspect'} evidence for incident ${inc.id}`}
                            onClick={() => setExpandedId(isExpanded ? null : inc.id)}
                            className="rounded border border-line bg-surface-inset px-2 py-0.5 text-[11px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg cursor-pointer"
                          >
                            {isExpanded ? 'Close' : 'Inspect'}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded ? (
                      <tr className="bg-surface-inset">
                        <td colSpan={7} className="border-t border-line p-4">
                          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                            <div className="grid flex-1 grid-cols-1 gap-2 font-mono text-[11px] text-fg-muted sm:grid-cols-2 lg:grid-cols-4">
                              <div className="truncate">
                                ID: <span className="text-fg">{inc.id}</span>
                              </div>
                              <div>
                                Server: <span className="text-fg">{inc.serverId}</span>
                              </div>
                              <div>
                                Last seen:{' '}
                                <span className="text-fg">
                                  {formatTimestamp(inc.lastSeenAt)}
                                </span>
                              </div>
                              <div>
                                Resolved:{' '}
                                <span className="text-fg">
                                  {inc.resolvedAt ? formatTimestamp(inc.resolvedAt) : '—'}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => copyEvidence(inc.id, parsedData ?? inc.data)}
                              className="shrink-0 rounded border border-line bg-surface px-2.5 py-1 text-[11px] text-fg-secondary hover:border-line-strong hover:text-fg cursor-pointer"
                            >
                              {copiedId === inc.id ? 'Copied' : 'Copy JSON'}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            <div className="rounded border border-line bg-canvas p-3">
                              <div className="mb-2 border-b border-line pb-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                                Metric Evidence
                              </div>
                              <pre className="max-h-72 overflow-auto text-[11px] leading-relaxed text-fg-secondary">
                                {parsedData?.metrics
                                  ? JSON.stringify(parsedData.metrics, null, 2)
                                  : 'No metric snapshot attached'}
                              </pre>
                            </div>
                            <div className="rounded border border-line bg-canvas p-3">
                              <div className="mb-2 border-b border-line pb-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                                Log Evidence
                              </div>
                              <pre className="max-h-72 overflow-auto text-[11px] leading-relaxed text-fg-secondary">
                                {parsedData?.logs
                                  ? JSON.stringify(parsedData.logs, null, 2)
                                  : 'No log slice attached'}
                              </pre>
                            </div>
                          </div>

                          {Array.isArray(parsedData?.processes) && parsedData.processes.length > 0 ? (
                            <div className="mt-3 rounded border border-line bg-canvas p-3">
                              <div className="mb-2 border-b border-line pb-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                                Top Processes at Detection
                              </div>
                              <table className="w-full border-collapse text-left font-mono text-[11px]">
                                <thead>
                                  <tr className="text-fg-muted">
                                    <th scope="col" className="py-1 pr-3">PID</th>
                                    <th scope="col" className="py-1 pr-3">Process</th>
                                    <th scope="col" className="py-1 pr-3 text-right">CPU %</th>
                                    <th scope="col" className="py-1 text-right">RAM %</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                  {parsedData.processes.map((proc) => (
                                    <tr key={proc.pid}>
                                      <td className="py-1 pr-3 text-fg-muted">{proc.pid}</td>
                                      <td className="py-1 pr-3 text-fg">{proc.name}</td>
                                      <td className="py-1 pr-3 text-right tabular-nums text-fg-secondary">
                                        {Number(proc.cpu_percent || 0).toFixed(1)}%
                                      </td>
                                      <td className="py-1 text-right tabular-nums text-fg-secondary">
                                        {Number(proc.mem_percent || 0).toFixed(1)}%
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : null}

                          {!parsedData?.metrics && !parsedData?.logs && !parsedData?.processes ? (
                            <pre className="mt-3 max-h-72 overflow-auto rounded border border-line bg-canvas p-3 text-[11px] leading-relaxed text-fg-secondary">
                              {JSON.stringify(parsedData ?? inc.data, null, 2)}
                            </pre>
                          ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
