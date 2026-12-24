export function MetricBar({ label, value }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0))

  const barColor =
    pct >= 85
      ? 'bg-red-500'
      : pct >= 70
        ? 'bg-amber-400'
        : 'bg-zinc-300'

  const valueColor =
    pct >= 85
      ? 'text-red-400'
      : pct >= 70
        ? 'text-amber-400'
        : 'text-fg'

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between font-mono text-[11px]">
        <span className="uppercase tracking-wider text-fg-secondary">{label}</span>
        <span className={`tabular-nums font-medium ${valueColor}`}>{pct.toFixed(1)}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} utilization`}
        aria-valuenow={Number(pct.toFixed(1))}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-full overflow-hidden rounded-xs bg-surface-inset ring-1 ring-inset ring-line"
      >
        <div
          className={`h-full transition-all duration-300 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
