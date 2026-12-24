import { useDispatch, useSelector } from 'react-redux'
import { EmptyState } from '../components/common/EmptyState'
import { MetricSparkline } from '../components/common/MetricSparkline'
import { setMetricsWindowSize } from '../store/slices/consoleSlice'
import {
  formatPercent,
  formatTimestamp,
  getServerName,
  truncateId,
} from '../utils/formatters'

const WINDOW_SIZES = [20, 40, 80, 150]

export function MetricsPage({ servers, metrics }) {
  const dispatch = useDispatch()
  const windowSize = useSelector((state) => state.console.metricsWindowSize)

  const windowedSamples = metrics.slice(0, windowSize)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-surface px-4 py-3">
        <div className="font-mono text-xs text-fg-secondary">
          Showing latest <span className="font-medium text-fg">{windowedSamples.length}</span> of{' '}
          <span className="font-medium text-fg">{metrics.length}</span> loaded samples
        </div>
        <div role="group" aria-label="Chart sample window" className="flex items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Window
          </span>
          {WINDOW_SIZES.map((size) => {
            const active = windowSize === size
            return (
              <button
                key={size}
                type="button"
                aria-pressed={active}
                onClick={() => dispatch(setMetricsWindowSize(size))}
                className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                  active
                    ? 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                    : 'border-line bg-surface-inset text-fg-secondary hover:border-line-strong hover:text-fg'
                }`}
              >
                {size}
              </button>
            )
          })}
        </div>
      </div>

      {metrics.length === 0 ? (
        <EmptyState
          title="No metric samples received"
          description="Start the Go agent to sample CPU, memory, and disk usage and post heartbeats to /v1/agents/metrics."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <MetricSparkline
              title="CPU Usage"
              samples={windowedSamples}
              valueKey="cpu"
              threshold={85}
            />
            <MetricSparkline
              title="Memory Usage"
              samples={windowedSamples}
              valueKey="ram"
              threshold={90}
            />
            <MetricSparkline
              title="Disk Usage"
              samples={windowedSamples}
              valueKey="space"
              threshold={85}
            />
          </div>

          <section aria-labelledby="sample-ledger-heading" className="space-y-3">
            <h2 id="sample-ledger-heading" className="text-xs font-semibold uppercase tracking-wider text-fg-secondary">
              Sample Ledger
            </h2>
            <div className="overflow-x-auto rounded-sm border border-line bg-surface">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-surface-inset font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                    <th scope="col" className="px-4 py-3">Timestamp</th>
                    <th scope="col" className="px-4 py-3">Host</th>
                    <th scope="col" className="px-4 py-3 text-right">CPU %</th>
                    <th scope="col" className="px-4 py-3 text-right">Memory %</th>
                    <th scope="col" className="px-4 py-3 text-right">Disk %</th>
                    <th scope="col" className="px-4 py-3 text-right">Sample ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono text-xs tabular-nums">
                  {windowedSamples.map((sample) => (
                    <tr key={sample.id} className="transition-colors hover:bg-surface-elevated/60">
                      <td className="whitespace-nowrap px-4 py-2.5 text-fg-secondary">
                        {formatTimestamp(sample.ts)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-sans text-fg">
                        {getServerName(servers, sample.serverId)}
                      </td>
                      <td className={`px-4 py-2.5 text-right ${sample.cpu >= 85 ? 'text-red-400 font-medium' : 'text-fg'}`}>
                        {formatPercent(sample.cpu)}
                      </td>
                      <td className={`px-4 py-2.5 text-right ${sample.ram >= 90 ? 'text-red-400 font-medium' : 'text-fg-secondary'}`}>
                        {formatPercent(sample.ram)}
                      </td>
                      <td className={`px-4 py-2.5 text-right ${sample.space >= 85 ? 'text-red-400 font-medium' : 'text-fg-secondary'}`}>
                        {formatPercent(sample.space)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-fg-muted">
                        {truncateId(sample.id, 14)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
