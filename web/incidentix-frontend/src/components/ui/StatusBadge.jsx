import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Info,
  Search,
  WifiOff,
} from 'lucide-react';

const CONFIGS = {
  online: {
    label: 'Online',
    classes: 'border-emerald-900/70 bg-emerald-950/50 text-emerald-300',
    icon: CircleDot,
  },
  offline: {
    label: 'Offline',
    classes: 'border-zinc-700 bg-zinc-900 text-zinc-400',
    icon: WifiOff,
  },
  open: {
    label: 'Open',
    classes: 'border-red-900/70 bg-red-950/50 text-red-300',
    icon: AlertOctagon,
  },
  investigating: {
    label: 'Investigating',
    classes: 'border-amber-900/70 bg-amber-950/50 text-amber-300',
    icon: Search,
  },
  reported: {
    label: 'Reported',
    classes: 'border-sky-900/70 bg-sky-950/50 text-sky-300',
    icon: Info,
  },
  solved: {
    label: 'Resolved',
    classes: 'border-emerald-900/70 bg-emerald-950/40 text-emerald-300',
    icon: CheckCircle2,
  },
  resolved: {
    label: 'Resolved',
    classes: 'border-emerald-900/70 bg-emerald-950/40 text-emerald-300',
    icon: CheckCircle2,
  },
  critical: {
    label: 'Critical',
    classes: 'border-red-900/70 bg-red-950/50 text-red-300',
    icon: AlertOctagon,
  },
  crit: {
    label: 'Critical',
    classes: 'border-red-900/70 bg-red-950/50 text-red-300',
    icon: AlertOctagon,
  },
  emerg: {
    label: 'Emergency',
    classes: 'border-red-900/70 bg-red-950/50 text-red-300',
    icon: AlertOctagon,
  },
  high: {
    label: 'High',
    classes: 'border-red-900/70 bg-red-950/40 text-red-300',
    icon: AlertTriangle,
  },
  error: {
    label: 'Error',
    classes: 'border-red-900/70 bg-red-950/40 text-red-300',
    icon: AlertTriangle,
  },
  err: {
    label: 'Error',
    classes: 'border-red-900/70 bg-red-950/40 text-red-300',
    icon: AlertTriangle,
  },
  warning: {
    label: 'Warning',
    classes: 'border-amber-900/70 bg-amber-950/40 text-amber-300',
    icon: AlertTriangle,
  },
  warn: {
    label: 'Warn',
    classes: 'border-amber-900/70 bg-amber-950/40 text-amber-300',
    icon: AlertTriangle,
  },
  medium: {
    label: 'Medium',
    classes: 'border-amber-900/70 bg-amber-950/40 text-amber-300',
    icon: AlertTriangle,
  },
  info: {
    label: 'Info',
    classes: 'border-zinc-700 bg-zinc-900 text-zinc-300',
    icon: Info,
  },
  notice: {
    label: 'Notice',
    classes: 'border-zinc-700 bg-zinc-900 text-zinc-300',
    icon: Info,
  },
  low: {
    label: 'Low',
    classes: 'border-zinc-700 bg-zinc-900 text-zinc-300',
    icon: Info,
  },
  admin: {
    label: 'Admin',
    classes: 'border-zinc-600 bg-zinc-800 text-zinc-100',
    icon: CircleDot,
  },
  user: {
    label: 'User',
    classes: 'border-zinc-800 bg-zinc-900 text-zinc-400',
    icon: CircleDot,
  },
};

export function StatusBadge({ value, labelOverride, className = '' }) {
  const key = String(value || '').toLowerCase();
  const cfg = CONFIGS[key] || {
    label: value || 'Unknown',
    classes: 'border-zinc-800 bg-zinc-900 text-zinc-300',
    icon: Info,
  };
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${cfg.classes} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}
