export function MetricBar({
  label,
  value = 0,
  threshold = 80,
  unit = '%',
  showLabel = true,
  className = '',
}) {
  const safeVal = Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Number(value))) : 0;
  const isCritical = threshold > 0 && safeVal >= threshold;
  const isWarn = !isCritical && threshold > 0 && safeVal >= threshold * 0.85;

  const barColor = isCritical
    ? 'bg-red-500'
    : isWarn
      ? 'bg-amber-400'
      : 'bg-zinc-300';

  return (
    <div className={`space-y-1 ${className}`}>
      {showLabel && (
        <div className="flex items-center justify-between text-[11px] tabular-nums">
          <span className="text-zinc-400">{label}</span>
          <span className={isCritical ? 'font-medium text-red-300' : 'text-zinc-200'}>
            {safeVal.toFixed(1)}
            {unit}
          </span>
        </div>
      )}
      <div
        role="meter"
        aria-label={label || 'Metric utilization'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Number(safeVal.toFixed(1))}
        className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/90"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${safeVal}%` }}
        />
      </div>
    </div>
  );
}
