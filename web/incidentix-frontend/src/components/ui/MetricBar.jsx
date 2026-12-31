export function MetricBar({
  label,
  value = null,
  threshold = null,
  unit = '%',
  showLabel = true,
  className = '',
}) {
  const hasValue = value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  const safeVal = hasValue ? Math.max(0, Math.min(100, Number(value))) : null;
  const hasThreshold = typeof threshold === 'number' && Number.isFinite(threshold) && threshold > 0;
  const isCritical = hasValue && hasThreshold && safeVal >= threshold;
  const isWarn = hasValue && hasThreshold && !isCritical && safeVal >= threshold * 0.85;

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
            {hasValue ? `${safeVal.toFixed(1)}${unit}` : 'No sample'}
          </span>
        </div>
      )}
      <div
        role={hasValue ? 'meter' : undefined}
        aria-label={label || 'Metric utilization'}
        aria-valuemin={hasValue ? 0 : undefined}
        aria-valuemax={hasValue ? 100 : undefined}
        aria-valuenow={hasValue ? Number(safeVal.toFixed(1)) : undefined}
        className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/90"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: hasValue ? `${safeVal}%` : '0%' }}
        />
      </div>
    </div>
  );
}
