import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'border border-zinc-200 bg-zinc-100 text-zinc-950 hover:bg-white active:bg-zinc-200 disabled:bg-zinc-800 disabled:border-zinc-800 disabled:text-zinc-500',
  secondary:
    'border border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800 active:bg-zinc-800/80 disabled:opacity-50',
  ghost:
    'border border-transparent bg-transparent text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 disabled:opacity-50',
  danger:
    'border border-red-900/70 bg-red-950/50 text-red-300 hover:border-red-800 hover:bg-red-950/80 disabled:opacity-50',
  success:
    'border border-emerald-900/70 bg-emerald-950/50 text-emerald-300 hover:border-emerald-800 hover:bg-emerald-950/80 disabled:opacity-50',
};

const SIZES = {
  xs: 'h-7 px-2.5 text-xs gap-1.5',
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-10 px-4 text-sm gap-2',
};

export function Button({
  type = 'button',
  variant = 'secondary',
  size = 'md',
  isLoading = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${VARIANTS[variant] || VARIANTS.secondary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
