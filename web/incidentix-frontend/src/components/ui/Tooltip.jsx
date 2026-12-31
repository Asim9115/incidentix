import { useId, useState } from 'react';

export function Tooltip({ content, children, className = '' }) {
  const [visible, setVisible] = useState(false);
  const id = useId();

  if (!content) return children;

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      <span aria-describedby={visible ? id : undefined} className="inline-flex">
        {children}
      </span>
      {visible && (
        <span
          id={id}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200 shadow-lg"
        >
          {content}
        </span>
      )}
    </span>
  );
}
