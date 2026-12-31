import { useMemo, useState } from 'react';
import { formatPercent, formatTime, formatTimeShort } from '../../utils/formatters';

const VB_W = 560;
const VB_H = 180;
const PAD = { top: 14, right: 14, bottom: 26, left: 36 };

export function TelemetryChart({
  title,
  subtitle,
  samples = [],
  valueKey = 'cpu',
  threshold,
  color = '#e4e4e7',
  fillColor = 'rgba(228, 228, 231, 0.08)',
  serverLookup = {},
  heightClass = 'h-48',
  emptyText = 'No telemetry samples recorded in this window.',
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const ordered = useMemo(() => {
    if (!Array.isArray(samples)) return [];
    return [...samples]
      .filter((s) => s && typeof s[valueKey] === 'number' && Number.isFinite(s[valueKey]) && s.ts)
      .sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
  }, [samples, valueKey]);

  const stats = useMemo(() => {
    if (ordered.length === 0) return { current: null, avg: null, peak: null };
    let sum = 0;
    let peak = -Infinity;
    for (const pt of ordered) {
      sum += pt[valueKey];
      if (pt[valueKey] > peak) peak = pt[valueKey];
    }
    return {
      current: ordered[ordered.length - 1][valueKey],
      avg: sum / ordered.length,
      peak,
    };
  }, [ordered, valueKey]);

  const plotW = VB_W - PAD.left - PAD.right;
  const plotH = VB_H - PAD.top - PAD.bottom;

  const points = useMemo(() => {
    if (ordered.length === 0) return [];
    const minTs = new Date(ordered[0].ts).getTime();
    const maxTs = new Date(ordered[ordered.length - 1].ts).getTime();
    const spanTs = maxTs - minTs;

    return ordered.map((sample, idx) => {
      const ts = new Date(sample.ts).getTime();
      const xRatio =
        ordered.length === 1
          ? 0.5
          : spanTs > 0
            ? (ts - minTs) / spanTs
            : idx / Math.max(1, ordered.length - 1);
      const val = Math.max(0, Math.min(100, sample[valueKey]));
      const x = PAD.left + xRatio * plotW;
      const y = PAD.top + (1 - val / 100) * plotH;
      return { x, y, val, sample, idx };
    });
  }, [ordered, valueKey, plotW, plotH]);

  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }, [points]);

  const areaPath = useMemo(() => {
    if (points.length < 2) return '';
    const baseY = (PAD.top + plotH).toFixed(1);
    return `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseY} L ${points[0].x.toFixed(1)} ${baseY} Z`;
  }, [linePath, points, plotH]);

  const thresholdY =
    typeof threshold === 'number' && threshold > 0 && threshold <= 100
      ? PAD.top + (1 - threshold / 100) * plotH
      : null;

  const activePoint =
    hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;

  const handlePointerMove = (e) => {
    if (points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const relX = ((e.clientX - rect.left) / rect.width) * VB_W;
    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i += 1) {
      const dist = Math.abs(points[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  const handleKeyDown = (e) => {
    if (points.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoverIdx((prev) => (prev === null ? 0 : Math.min(points.length - 1, prev + 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoverIdx((prev) => (prev === null ? points.length - 1 : Math.max(0, prev - 1)));
    } else if (e.key === 'Escape') {
      setHoverIdx(null);
    }
  };

  const midSample =
    ordered.length >= 3 ? ordered[Math.floor(ordered.length / 2)] : null;

  return (
    <section
      aria-label={title}
      className="rounded-lg border border-zinc-800/90 bg-[#111113] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800/70 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-200">
              {title}
            </h3>
            {subtitle && (
              <span className="text-[11px] text-zinc-500">{subtitle}</span>
            )}
          </div>
          {typeof threshold === 'number' && threshold > 0 && (
            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
              Alert threshold: {threshold}%
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
          <div>
            <span className="text-zinc-500">Current </span>
            <span className="font-mono font-medium text-zinc-100">
              {stats.current !== null ? formatPercent(stats.current) : '—'}
            </span>
          </div>
          <div>
            <span className="text-zinc-500">Average </span>
            <span className="font-mono text-zinc-300">
              {stats.avg !== null ? formatPercent(stats.avg) : '—'}
            </span>
          </div>
          <div>
            <span className="text-zinc-500">Peak </span>
            <span className="font-mono text-zinc-300">
              {stats.peak !== null ? formatPercent(stats.peak) : '—'}
            </span>
          </div>
          <span className="text-zinc-600">{ordered.length} samples</span>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className={`flex items-center justify-center ${heightClass} text-xs text-zinc-500`}>
          {emptyText}
        </div>
      ) : (
        <div className="relative mt-3">
          {activePoint && (
            <div className="pointer-events-none absolute right-2 top-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-800 bg-[#09090b]/95 px-2.5 py-1.5 text-[11px] tabular-nums shadow-lg">
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-zinc-100">
                  {formatPercent(activePoint.val)}
                </span>
                {serverLookup[activePoint.sample.server_id] && (
                  <span className="text-zinc-400">
                    {serverLookup[activePoint.sample.server_id]}
                  </span>
                )}
              </div>
              <span className="font-mono text-zinc-400">
                {formatTime(activePoint.sample.ts)}
              </span>
            </div>
          )}

          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            tabIndex={0}
            role="img"
            aria-label={`${title} time series chart with ${ordered.length} samples. Use left and right arrow keys to inspect samples.`}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoverIdx(null)}
            onKeyDown={handleKeyDown}
            onBlur={() => setHoverIdx(null)}
            className={`w-full ${heightClass} select-none overflow-visible focus:outline-none`}
          >
            {/* Horizontal grid lines */}
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = PAD.top + (1 - tick / 100) * plotH;
              return (
                <g key={tick}>
                  <line
                    x1={PAD.left}
                    y1={y}
                    x2={VB_W - PAD.right}
                    y2={y}
                    stroke="#27272a"
                    strokeWidth="1"
                  />
                  {tick % 50 === 0 && (
                    <text
                      x={PAD.left - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="#71717a"
                      fontSize="9"
                      fontFamily="ui-monospace, monospace"
                    >
                      {tick}%
                    </text>
                  )}
                </g>
              );
            })}

            {/* Threshold line */}
            {thresholdY !== null && (
              <line
                x1={PAD.left}
                y1={thresholdY}
                x2={VB_W - PAD.right}
                y2={thresholdY}
                stroke="#ef4444"
                strokeOpacity="0.55"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
            )}

            {/* Area & Line */}
            {areaPath && <path d={areaPath} fill={fillColor} />}
            {linePath && points.length > 1 && (
              <path
                d={linePath}
                fill="none"
                stroke={color}
                strokeWidth="1.75"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Single point marker if only 1 sample */}
            {points.length === 1 && (
              <circle
                cx={points[0].x}
                cy={points[0].y}
                r="3.5"
                fill={color}
              />
            )}

            {/* Active crosshair */}
            {activePoint && (
              <g>
                <line
                  x1={activePoint.x}
                  y1={PAD.top}
                  x2={activePoint.x}
                  y2={PAD.top + plotH}
                  stroke="#52525b"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="4"
                  fill="#09090b"
                  stroke={color}
                  strokeWidth="2"
                />
              </g>
            )}

            {/* X-axis timestamps */}
            <text
              x={PAD.left}
              y={VB_H - 6}
              textAnchor="start"
              fill="#71717a"
              fontSize="9"
              fontFamily="ui-monospace, monospace"
            >
              {formatTimeShort(ordered[0].ts)}
            </text>
            {midSample && (
              <text
                x={PAD.left + plotW / 2}
                y={VB_H - 6}
                textAnchor="middle"
                fill="#71717a"
                fontSize="9"
                fontFamily="ui-monospace, monospace"
              >
                {formatTimeShort(midSample.ts)}
              </text>
            )}
            {ordered.length > 1 && (
              <text
                x={VB_W - PAD.right}
                y={VB_H - 6}
                textAnchor="end"
                fill="#71717a"
                fontSize="9"
                fontFamily="ui-monospace, monospace"
              >
                {formatTimeShort(ordered[ordered.length - 1].ts)}
              </text>
            )}
          </svg>
        </div>
      )}
    </section>
  );
}
