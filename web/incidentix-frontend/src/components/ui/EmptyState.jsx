import { Inbox } from 'lucide-react';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'No data recorded',
  description,
  action = null,
  className = '',
}) {
  return (
    <div
      role="status"
      className={`flex flex-col gap-3 border-y border-zinc-800 px-4 py-5 sm:flex-row sm:items-center ${className}`}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center text-zinc-500">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-zinc-200">{title}</p>
        {description && <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
