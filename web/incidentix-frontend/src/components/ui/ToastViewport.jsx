import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { dismissToast } from '../../store/slices/toastSlice';

const STYLES = {
  success: {
    border: 'border-emerald-900/70 bg-[#111113]',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
  },
  error: {
    border: 'border-red-900/70 bg-[#111113]',
    icon: AlertTriangle,
    iconColor: 'text-red-400',
  },
  warning: {
    border: 'border-amber-900/70 bg-[#111113]',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
  },
  info: {
    border: 'border-zinc-800 bg-[#111113]',
    icon: Info,
    iconColor: 'text-zinc-300',
  },
};

function ToastItem({ item, onDismiss }) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onDismiss(item.id);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [item.id, onDismiss]);

  const cfg = STYLES[item.type] || STYLES.info;
  const Icon = cfg.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto flex w-80 max-w-[calc(100vw-2rem)] items-start gap-2.5 rounded-lg border ${cfg.border} p-3 shadow-xl`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-xs">
        {item.title && <p className="font-medium text-zinc-100">{item.title}</p>}
        {item.description && (
          <p className="mt-0.5 text-zinc-400">{item.description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastViewport() {
  const dispatch = useDispatch();
  const items = useSelector((state) => state.toast.items);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {items.map((item) => (
        <ToastItem
          key={item.id}
          item={item}
          onDismiss={(id) => dispatch(dismissToast(id))}
        />
      ))}
    </div>
  );
}
