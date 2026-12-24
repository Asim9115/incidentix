import { useState } from 'react'
import { formatShortTime } from '../../utils/formatters'

export function MetricSparkline({
  title,
  samples,
  valueKey,
  unit = '%',
  height = 176,
  threshold = 85,
}) {
  const [hoverIndex, setHoverIndex] = useState(null)

  const ordered = [...samples].reverse()
  const width = 560
  const padLeft = 36
  const padRight = 12
  const padTop = 14
  const padBottom = 24
  const innerWidth = width - padLeft - padRight
  const innerHeight = height - padTop - padBottom

  const values = ordered.map((s) => Math.min(100, Math.max(0, Number(s[valueKey]) || 0)))
  const latest = values.length > 0 ? values[values.length - 1] : 0
  const avg =
    values.length > 0
      ? values.reduce((acc, v) => acc + v, 0) / values.length
      : 0
  const peak = values.length > 0 ? Math.max(...values) : 0

  const strokeColor =
    threshold !== null && latest >= threshold ? '#f87171' : '#e4e4e7'

  const coords = values.map((val, idx) => {
    const x =
      values.length === 1
        ? padLeft + innerWidth / 2
        : padLeft + (idx / (values.length - 1)) * innerWidth
    const y = padTop + innerHeight - (val / 100) * innerHeight
    return { x, y, val, sample: ordered[idx] }
  })

  const polylinePoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const areaPath =
    coords.length > 1
      ? `M ${coords[0].x.toFixed(1)},${(padTop + innerHeight).toFixed(1)} ` +
        coords.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
        ` L ${coords[coords.length - 1].x.toFixed(1)},${(padTop + innerHeight).toFixed(1)} Z`
      : ''

  const activePoint =
    hoverIndex !== null && coords[hoverIndex] ? coords[hoverIndex] : null

  const thresholdY =
    threshold !== null && threshold >= 0 && threshold <= 100
      ? padTop + innerHeight - (threshold / 100) * innerHeight
      : null

  const summary =
    values.length === 0
      ? `${title}: no metric samples available`
      : `${title}: latest ${latest.toFixed(1)}${unit}, average ${avg.toFixed(1)}${unit}, peak ${peak.toFixed(1)}${unit} across ${values.length} samples`

  return (
    <div className="rounded-sm border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2.5">
        <div>
          <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-fg-secondary">
            {title}
          </h3>
          <p className="mt-0.5 font-mono text-[11px] text-fg-muted">
            {activePoint
              ? `${formatShortTime(activePoint.sample.ts)} UTC · ${activePoint.val.toFixed(1)}${unit}`
              : `${values.length} samples${threshold !== null ? ` · limit ${threshold}${unit}` : ''}`}
          </p>
        </div>
        <div className="flex items-baseline gap-4 font-mono text-xs tabular-nums">
          <div>
            <span className="text-[10px] uppercase text-fg-muted">Now </span>
            <span className={`text-sm font-semibold ${threshold !== null && latest >= threshold ? 'text-red-400' : 'text-fg'}`}>
              {latest.toFixed(1)}
              {unit}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase text-fg-muted">Avg </span>
            <span className="text-fg-secondary">
              {avg.toFixed(1)}
              {unit}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase text-fg-muted">Peak </span>
            <span className={peak >= (threshold ?? 101) ? 'text-red-400' : 'text-fg-secondary'}>
              {peak.toFixed(1)}
              {unit}
            </span>
          </div>
        </div>
      </div>

      {values.length === 0 ? (
        <div
          className="flex items-center justify-center font-mono text-xs text-fg-muted"
          style={{ height }}
        >
          No metric samples in current selection
        </div>
      ) : (
        <svg
          role="img"
          aria-label={summary}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full overflow-visible select-none"
          onMouseLeave={() => setHoverIndex(null)}
        >
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = padTop + innerHeight - (tick / 100) * innerHeight
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#1f1f23"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="#71717a"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                >
                  {tick}
                </text>
              </g>
            )
          })}

          {thresholdY !== null ? (
            <line
              x1={padLeft}
              y1={thresholdY}
              x2={width - padRight}
              y2={thresholdY}
              stroke="#52525b"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          ) : null}

          {areaPath ? (
            <path d={areaPath} fill={strokeColor} fillOpacity="0.05" />
          ) : null}

          {coords.length > 1 ? (
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />
          ) : null}

          {coords.map((p, idx) => (
            <g key={p.sample.id || idx}>
              <circle
                cx={p.x}
                cy={p.y}
                r={hoverIndex === idx ? 3.5 : coords.length <= 16 ? 2 : 0}
                fill={strokeColor}
              />
              <rect
                x={p.x - Math.max(4, innerWidth / Math.max(coords.length, 1) / 2)}
                y={padTop}
                width={Math.max(8, innerWidth / Math.max(coords.length, 1))}
                height={innerHeight}
                fill="transparent"
                onMouseEnter={() => setHoverIndex(idx)}
              />
            </g>
          ))}

          {activePoint ? (
            <line
              x1={activePoint.x}
              y1={padTop}
              x2={activePoint.x}
              y2={padTop + innerHeight}
              stroke="#71717a"
              strokeDasharray="2 2"
              strokeWidth="1"
            />
          ) : null}

          {ordered.length > 0 ? (
            <>
              <text
                x={padLeft}
                y={height - 5}
                textAnchor="start"
                fill="#71717a"
                fontSize="9"
                fontFamily="var(--font-mono)"
              >
                {formatShortTime(ordered[0].ts)}
              </text>
              <text
                x={width - padRight}
                y={height - 5}
                textAnchor="end"
                fill="#71717a"
                fontSize="9"
                fontFamily="var(--font-mono)"
              >
                {formatShortTime(ordered[ordered.length - 1].ts)}
              </text>
            </>
          ) : null}
        </svg>
      )}
    </div>
  )
}
