import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export function TableContainer({ className = '', children }) {
  return (
    <div className={`overflow-x-auto rounded-lg border border-zinc-800/90 bg-[#111113] ${className}`}>
      {children}
    </div>
  );
}

export function Table({ className = '', children }) {
  return <table className={`w-full border-collapse text-left text-xs ${className}`}>{children}</table>;
}

export function TableHead({ children }) {
  return (
    <thead className="border-b border-zinc-800 bg-[#0d0d0f] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
      {children}
    </thead>
  );
}

export function SortableTh({
  label,
  sortKey,
  activeSort,
  onSort,
  align = 'left',
  className = '',
}) {
  const isActive = activeSort?.key === sortKey;
  const dir = isActive ? activeSort.direction : null;

  return (
    <th
      scope="col"
      aria-sort={
        isActive ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'
      }
      className={`px-3.5 py-2.5 ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 font-medium uppercase tracking-wider text-zinc-400 hover:text-zinc-100 cursor-pointer ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span>{label}</span>
        {!isActive && <ArrowUpDown className="h-3 w-3 text-zinc-600" aria-hidden="true" />}
        {isActive && dir === 'asc' && <ArrowUp className="h-3 w-3 text-zinc-200" aria-hidden="true" />}
        {isActive && dir === 'desc' && <ArrowDown className="h-3 w-3 text-zinc-200" aria-hidden="true" />}
      </button>
    </th>
  );
}
