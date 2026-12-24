import { extractErrorMessage } from '../../utils/formatters'

export function ErrorBanner({ error, onRetry }) {
  if (!error) return null

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-red-900/70 bg-red-950/40 px-4 py-3 text-xs"
    >
      <div className="flex items-center gap-3">
        <span className="rounded-xs border border-red-800 bg-red-950 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-red-300">
          Error
        </span>
        <span className="text-fg">{extractErrorMessage(error)}</span>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-sm border border-zinc-700 bg-surface px-2.5 py-1 font-mono text-[11px] font-medium text-fg transition-colors hover:border-zinc-500 cursor-pointer"
        >
          Retry
        </button>
      ) : null}
    </div>
  )
}
