export function StatusBadge({ value }) {
  const normalized = String(value || 'INFO').toUpperCase()

  let classes = 'border-zinc-800 bg-zinc-900 text-zinc-400'
  let dot = null

  if (
    normalized === 'CRITICAL' ||
    normalized === 'CRIT' ||
    normalized === 'FATAL' ||
    normalized === 'EMERGENCY' ||
    normalized === 'ALERT'
  ) {
    classes = 'border-red-900/80 bg-red-950/60 text-red-300'
  } else if (
    normalized === 'HIGH' ||
    normalized === 'ERROR' ||
    normalized === 'ERR' ||
    normalized === 'OPEN'
  ) {
    classes = 'border-zinc-700 bg-zinc-900 text-red-400'
    dot = 'bg-red-500'
  } else if (
    normalized === 'WARN' ||
    normalized === 'WARNING' ||
    normalized === 'MEDIUM' ||
    normalized === 'INVESTIGATING'
  ) {
    classes = 'border-zinc-700 bg-zinc-900 text-amber-400'
    dot = 'bg-amber-400'
  } else if (
    normalized === 'ONLINE' ||
    normalized === 'SOLVED' ||
    normalized === 'OK'
  ) {
    classes = 'border-zinc-800 bg-zinc-900 text-zinc-200'
    dot = 'bg-emerald-500'
  } else if (normalized === 'OFFLINE') {
    classes = 'border-zinc-800 bg-zinc-950 text-zinc-500'
    dot = 'bg-zinc-600'
  } else if (normalized === 'INFO' || normalized === 'NOTICE' || normalized === 'REPORTED') {
    classes = 'border-zinc-800 bg-zinc-900 text-zinc-300'
  } else if (normalized === 'DEBUG' || normalized === 'TRACE' || normalized === 'LOW') {
    classes = 'border-zinc-800 bg-zinc-950 text-zinc-500'
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none tracking-wide uppercase ${classes}`}
    >
      {dot ? <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dot}`} /> : null}
      {normalized}
    </span>
  )
}
