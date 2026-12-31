/**
 * Geometric Incidentix logo mark — restrained infrastructure aesthetic.
 */
export function BrandLogo({ size = 24, showWordmark = true, subtitle }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className="flex shrink-0 items-center justify-center rounded-md border border-zinc-700/80 bg-zinc-900 text-zinc-100"
        style={{ width: size + 8, height: size + 8 }}
        aria-hidden="true"
      >
        <svg
          width={size * 0.72}
          height={size * 0.72}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
        </svg>
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className="text-sm font-semibold tracking-tight text-zinc-100">
            Incidentix
          </span>
          {subtitle && (
            <span className="mt-0.5 text-[11px] text-zinc-500">{subtitle}</span>
          )}
        </div>
      )}
    </div>
  );
}
