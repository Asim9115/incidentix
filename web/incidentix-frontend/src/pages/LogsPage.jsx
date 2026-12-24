import { Fragment, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { EmptyState } from '../components/common/EmptyState'
import { StatusBadge } from '../components/common/StatusBadge'
import {
  setLogSearchQuery,
  setLogServiceFilter,
  setLogSeverityFilter,
} from '../store/slices/consoleSlice'
import {
  formatTimestamp,
  getServerName,
  parseJsonSafe,
} from '../utils/formatters'

const SEVERITIES = ['ALL', 'DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL']

export function LogsPage({ servers, logs }) {
  const dispatch = useDispatch()
  const { logSeverityFilter, logServiceFilter, logSearchQuery } = useSelector(
    (state) => state.console,
  )
  const [expandedId, setExpandedId] = useState(null)
  const [copiedId, setCopiedId] = useState('')

  const services = useMemo(() => {
    const unique = new Set()
    for (const entry of logs) {
      if (entry.service) unique.add(entry.service)
    }
    return ['ALL', ...Array.from(unique).sort()]
  }, [logs])

  const filteredLogs = useMemo(() => {
    const q = logSearchQuery.trim().toLowerCase()
    return logs.filter((entry) => {
      if (logSeverityFilter !== 'ALL') {
        const sev = entry.severity
        if (logSeverityFilter === 'WARNING') {
          if (sev !== 'WARNING' && sev !== 'WARN') return false
        } else if (sev !== logSeverityFilter) {
          return false
        }
      }
      if (logServiceFilter !== 'ALL' && entry.service !== logServiceFilter) {
        return false
      }
      if (q) {
        const hay = `${entry.message} ${entry.service} ${entry.source}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [logs, logSeverityFilter, logServiceFilter, logSearchQuery])

  const hasFilters =
    logSeverityFilter !== 'ALL' || logServiceFilter !== 'ALL' || logSearchQuery.trim() !== ''

  const clearLogFilters = () => {
    dispatch(setLogSeverityFilter('ALL'))
    dispatch(setLogServiceFilter('ALL'))
    dispatch(setLogSearchQuery(''))
  }

  const copyPayload = async (id, payload) => {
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
        <div role="group" aria-label="Filter logs by severity" className="flex flex-wrap items-center gap-1.5">
          {SEVERITIES.map((sev) => {
            const active = logSeverityFilter === sev
            return (
              <button
                key={sev}
                type="button"
                aria-pressed={active}
                onClick={() => dispatch(setLogSeverityFilter(sev))}
                className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors cursor-pointer ${
                  active
                    ? 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                    : 'border-line bg-surface-inset text-fg-secondary hover:border-line-strong hover:text-fg'
                }`}
              >
                {sev === 'WARNING' ? 'WARN' : sev}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="log-service-filter" className="sr-only">
            Filter by service
          </label>
          <select
            id="log-service-filter"
            value={logServiceFilter}
            onChange={(e) => dispatch(setLogServiceFilter(e.target.value))}
            className="rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none cursor-pointer"
          >
            {services.map((svc) => (
              <option key={svc} value={svc}>
                {svc === 'ALL' ? 'All Services' : svc}
              </option>
            ))}
          </select>

          <label htmlFor="log-search-input" className="sr-only">
            Search log entries
          </label>
          <input
            id="log-search-input"
            data-search-input="true"
            type="search"
            value={logSearchQuery}
            onChange={(e) => dispatch(setLogSearchQuery(e.target.value))}
            placeholder="Search message, service… (/)"
            className="w-full rounded-sm border border-line bg-surface-inset px-3 py-1.5 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none sm:w-64"
          />

          {hasFilters ? (
            <button
              type="button"
              onClick={clearLogFilters}
              className="rounded border border-line bg-surface-elevated px-2.5 py-1.5 font-mono text-[11px] text-fg-secondary hover:text-fg cursor-pointer"
            >
              Reset
            </button>
          ) : null}
        </div>
      </div>

      <div className="font-mono text-[11px] text-fg-muted">
        Showing <span className="text-fg">{filteredLogs.length}</span> of{' '}
        <span className="text-fg">{logs.length}</span> loaded entries
      </div>

      {filteredLogs.length === 0 ? (
        <EmptyState
          title="No matching log entries"
          description="Adjust severity, service, or search filters, or wait for the agent to post normalized journal entries."
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearLogFilters}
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
                <th scope="col" className="px-4 py-3">Timestamp</th>
                <th scope="col" className="px-4 py-3">Severity</th>
                <th scope="col" className="px-4 py-3">Host</th>
                <th scope="col" className="px-4 py-3">Service</th>
                <th scope="col" className="px-4 py-3">Message</th>
                <th scope="col" className="px-4 py-3 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line font-mono text-xs">
              {filteredLogs.map((entry) => {
                const isExpanded = expandedId === entry.id
                const parsedData = parseJsonSafe(entry.data)

                return (
                  <Fragment key={entry.id}>
                    <tr
                      className={`transition-colors ${
                        isExpanded ? 'bg-surface-elevated/80' : 'hover:bg-surface-elevated/50'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 text-fg-secondary">
                        {formatTimestamp(entry.timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <StatusBadge value={entry.severity} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-sans text-fg">
                        {getServerName(servers, entry.serverId)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-fg-secondary">
                        {entry.service || entry.source || '—'}
                      </td>
                      <td className="max-w-xl truncate px-4 py-2.5 text-fg">
                        {entry.message}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? 'Hide' : 'Inspect'} JSON payload for log ${entry.id}`}
                          onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                          className="rounded border border-line bg-surface-inset px-2 py-0.5 text-[11px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg cursor-pointer"
                        >
                          {isExpanded ? 'Hide' : 'JSON'}
                        </button>
                      </td>
                    </tr>
                    {isExpanded ? (
                      <tr className="bg-surface-inset">
                        <td colSpan={6} className="border-t border-line p-4">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="grid flex-1 grid-cols-2 gap-3 text-[11px] sm:grid-cols-4">
                              <div>
                                <span className="text-fg-muted uppercase">Source: </span>
                                <span className="text-fg">{entry.source || '—'}</span>
                              </div>
                              <div>
                                <span className="text-fg-muted uppercase">Hostname: </span>
                                <span className="text-fg">{parsedData?.hostname || '—'}</span>
                              </div>
                              <div>
                                <span className="text-fg-muted uppercase">PID: </span>
                                <span className="text-fg">{parsedData?.pid || '—'}</span>
                              </div>
                              <div className="truncate">
                                <span className="text-fg-muted uppercase">Cursor: </span>
                                <span className="text-fg">{entry.cursor || '—'}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => copyPayload(entry.id, parsedData ?? entry.data)}
                              className="shrink-0 rounded border border-line bg-surface px-2.5 py-1 text-[11px] text-fg-secondary hover:border-line-strong hover:text-fg cursor-pointer"
                            >
                              {copiedId === entry.id ? 'Copied' : 'Copy JSON'}
                            </button>
                          </div>
                          <pre className="max-h-72 overflow-auto rounded border border-line bg-canvas p-3 text-[11px] leading-relaxed text-fg-secondary">
                            {JSON.stringify(parsedData ?? entry.data, null, 2)}
                          </pre>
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
