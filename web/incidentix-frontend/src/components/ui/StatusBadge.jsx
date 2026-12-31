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
    classes: 'text-emerald-300',
    icon: CircleDot,
  },
  offline: {
    label: 'Offline',
    classes: 'text-zinc-400',
    icon: WifiOff,
  },
  open: {
    label: 'Open',
    classes: 'text-red-300',
    icon: AlertOctagon,
  },
  investigating: {
    label: 'Investigating',
    classes: 'text-amber-300',
    icon: Search,
  },
  reported: {
    label: 'Reported',
    classes: 'text-sky-300',
    icon: Info,
  },
  solved: {
    label: 'Resolved',
    classes: 'text-emerald-300',
    icon: CheckCircle2,
  },
  resolved: {
    label: 'Resolved',
    classes: 'text-emerald-300',
    icon: CheckCircle2,
  },
  critical: {
    label: 'Critical',
    classes: 'text-red-300',
    icon: AlertOctagon,
  },
  crit: {
    label: 'Critical',
    classes: 'text-red-300',
    icon: AlertOctagon,
  },
  emerg: {
    label: 'Emergency',
    classes: 'text-red-300',
    icon: AlertOctagon,
  },
  high: {
    label: 'High',
    classes: 'text-red-300',
    icon: AlertTriangle,
  },
  error: {
    label: 'Error',
    classes: 'text-red-300',
    icon: AlertTriangle,
  },
  err: {
    label: 'Error',
    classes: 'text-red-300',
    icon: AlertTriangle,
  },
  warning: {
    label: 'Warning',
    classes: 'text-amber-300',
    icon: AlertTriangle,
  },
  warn: {
    label: 'Warn',
    classes: 'text-amber-300',
    icon: AlertTriangle,
  },
  medium: {
    label: 'Medium',
    classes: 'text-amber-300',
    icon: AlertTriangle,
  },
  info: {
    label: 'Info',
    classes: 'text-zinc-300',
    icon: Info,
  },
  notice: {
    label: 'Notice',
    classes: 'text-zinc-300',
    icon: Info,
  },
  low: {
    label: 'Low',
    classes: 'text-zinc-300',
    icon: Info,
  },
  admin: {
    label: 'Admin',
    classes: 'text-zinc-100',
    icon: CircleDot,
  },
  user: {
    label: 'User',
    classes: 'text-zinc-400',
    icon: CircleDot,
  },
};

export function StatusBadge({ value, labelOverride, className = '' }) {
  const key = String(value || '').toLowerCase();
  const cfg = CONFIGS[key] || {
    label: value || 'Unknown',
    classes: 'text-zinc-300',
    icon: Info,
  };
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-medium leading-4 whitespace-nowrap ${cfg.classes} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}
