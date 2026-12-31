export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={`rounded-lg border border-zinc-800/90 bg-[#111113] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = '', children, action = null }) {
  return (
    <div
      className={`flex items-start justify-between gap-3 border-b border-zinc-800/80 px-4 py-3 ${className}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardTitle({ className = '', children }) {
  return (
    <h2 className={`text-sm font-medium text-zinc-100 ${className}`}>
      {children}
    </h2>
  );
}

export function CardDescription({ className = '', children }) {
  return (
    <p className={`mt-0.5 text-xs text-zinc-500 ${className}`}>{children}</p>
  );
}

export function CardContent({ className = '', children }) {
  return <div className={`p-4 ${className}`}>{children}</div>;
}

export function MetricCard({
  label,
  value,
  subvalue,
  icon: Icon = null,
  statusTone = 'neutral',
  className = '',
}) {
  const toneBorder =
    statusTone === 'critical'
      ? 'border-red-900/60'
      : statusTone === 'warning'
        ? 'border-amber-900/60'
        : 'border-zinc-800/90';

  return (
    <div
      className={`rounded-lg border ${toneBorder} bg-[#111113] px-4 py-3.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          {label}
        </span>
        {Icon && <Icon className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
          {value}
        </span>
      </div>
      {subvalue && (
        <p className="mt-1 text-xs text-zinc-500 tabular-nums">{subvalue}</p>
      )}
    </div>
  );
}
