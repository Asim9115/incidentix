import { AlertTriangle, RotateCw } from 'lucide-react';
import { Button } from './Button';

export function ErrorBanner({
  title = 'Failed to load data',
  message,
  onRetry,
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col gap-3 rounded-lg border border-red-900/60 bg-red-950/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
        <div className="text-xs">
          <p className="font-medium text-red-200">{title}</p>
          {message && <p className="mt-0.5 text-red-300/80">{message}</p>}
        </div>
      </div>
      {onRetry && (
        <Button
          variant="danger"
          size="xs"
          onClick={onRetry}
          className="self-start sm:self-center shrink-0"
        >
          <RotateCw className="h-3 w-3" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}
