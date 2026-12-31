import { ChevronDown } from 'lucide-react';
import { useId } from 'react';

export function Select({
  label,
  id,
  options = [],
  className = '',
  selectClassName = '',
  children,
  ...props
}) {
  const autoId = useId();
  const selectId = id || autoId;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-medium text-zinc-300"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={`w-full appearance-none rounded-md border border-zinc-800 bg-[#09090b] py-1.5 pl-3 pr-8 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 focus:border-zinc-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${selectClassName}`}
          {...props}
        >
          {options.length > 0
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
