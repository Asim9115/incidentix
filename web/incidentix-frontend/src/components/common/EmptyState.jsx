export function EmptyState({ title, description, action }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-sm border border-line bg-surface px-6 py-12 text-center"
    >
      <div
        aria-hidden="true"
        className="mx-auto mb-3 flex h-8 w-8 items-center justify-center rounded-sm border border-line bg-surface-elevated font-mono text-xs text-fg-muted"
      >
        —
      </div>
      <h3 className="text-sm font-medium text-fg">{title}</h3>
      {description ? (
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-fg-secondary">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
