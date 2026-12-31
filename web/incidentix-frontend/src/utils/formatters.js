/**
 * Shared formatting, defensive normalization, and error presentation utilities.
 */

export const EMPTY_ARRAY = [];

export function normalizeArrayResponse(data) {
  return Array.isArray(data) ? data : [];
}

export function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatPercent(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}

export function formatTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatTimeShort(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 0) return 'just now';
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatDurationBetween(startIso, endIso) {
  if (!startIso) return '—';
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '—';
  const totalSec = Math.floor((end - start) / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  if (mins < 60) return `${mins}m ${totalSec % 60}s`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function extractLogHostname(logs) {
  if (!Array.isArray(logs)) return null;
  for (const entry of logs) {
    const host = entry?.data?.hostname;
    if (typeof host === 'string' && host.trim()) return host.trim();
  }
  return null;
}

export function getRangeBounds(rangeKey) {
  const now = new Date();
  const to = now.toISOString();
  const msMap = {
    '15m': 15 * 60 * 1000,
    '1h': 60 * 60 * 1000,
    '6h': 6 * 60 * 60 * 1000,
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
  };
  const offset = msMap[rangeKey];
  if (!offset) return { from: '', to: '' };
  return {
    from: new Date(now.getTime() - offset).toISOString(),
    to,
  };
}

export function severityRank(sev) {
  const normalized = String(sev || '').toLowerCase();
  if (normalized === 'critical' || normalized === 'crit' || normalized === 'emerg') return 4;
  if (normalized === 'high' || normalized === 'error' || normalized === 'err') return 3;
  if (normalized === 'warning' || normalized === 'warn' || normalized === 'medium') return 2;
  if (normalized === 'info' || normalized === 'notice' || normalized === 'low') return 1;
  return 0;
}

export function statusRank(status) {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'open') return 4;
  if (normalized === 'investigating') return 3;
  if (normalized === 'reported') return 2;
  if (normalized === 'solved' || normalized === 'resolved') return 1;
  return 0;
}

/**
 * Converts RTK Query errors or thrown errors into concise, user-safe messages
 * without exposing raw server stack traces.
 */
export function formatApiError(err, fallback = 'Request failed. Please try again.') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;

  const status = err.status;
  if (status === 'FETCH_ERROR') {
    return 'Unable to reach the Incidentix API server. Verify your network connection and backend availability.';
  }
  if (status === 'TIMEOUT_ERROR') {
    return 'The request timed out while waiting for the Incidentix backend.';
  }
  if (status === 'PARSING_ERROR') {
    return 'Received an unexpected response format from the backend.';
  }
  if (status === 401) {
    return err.data?.error || 'Your session is invalid or has expired. Please sign in again.';
  }
  if (status === 403) {
    return err.data?.error || 'You do not have permission to perform this action.';
  }
  if (status === 404) {
    return err.data?.error || 'The requested resource was not found.';
  }
  if (status === 429) {
    return 'Too many requests sent to the backend. Please wait a moment and try again.';
  }
  if (typeof status === 'number' && status >= 500) {
    return err.data?.error || 'The backend encountered an internal error. Please try again shortly.';
  }
  if (err.data && typeof err.data.error === 'string' && err.data.error.trim()) {
    return err.data.error;
  }
  if (typeof err.error === 'string' && err.error.trim()) {
    return err.error;
  }
  if (typeof err.message === 'string' && err.message.trim()) {
    return err.message;
  }
  return fallback;
}
