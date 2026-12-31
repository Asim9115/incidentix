import { useId } from 'react';

export function Input({
  label,
  hint,
  error,
  id,
  className = '',
  inputClassName = '',
  mono = false,
  rightSlot = null,
  ...props
}) {
  const autoId = useId();
  const inputId = id || autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-zinc-300"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          id={inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy || undefined}
          className={`w-full rounded-md border bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 transition-colors focus:outline-none focus:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-50 ${
            error ? 'border-red-500/70 focus:border-red-400' : 'border-zinc-800'
          } ${mono ? 'font-mono text-xs' : ''} ${rightSlot ? 'pr-9' : ''} ${inputClassName}`}
          {...props}
        />
        {rightSlot && (
          <div className="absolute right-2 flex items-center">{rightSlot}</div>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={hintId} className="text-[11px] text-zinc-500">
          {hint}
        </p>
      )}
    </div>
  );
}
