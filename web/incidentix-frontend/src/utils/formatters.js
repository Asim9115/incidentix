export function formatTimestamp(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toISOString().replace('T', ' ').slice(0, 19) + 'Z'
}

export function formatShortTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toISOString().slice(11, 19)
}

export function formatRelativeTime(value) {
  if (!value) return 'never'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  return `${diffDays}d ago`
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '0.0%'
  }
  return `${Number(value).toFixed(1)}%`
}

export function truncateId(id, length = 12) {
  if (!id) return '—'
  if (id.length <= length) return id
  return `${id.slice(0, length)}…`
}

export function maskToken(token) {
  if (!token) return '—'
  if (token.length <= 10) return '••••••••••'
  return `${token.slice(0, 6)}••••••••${token.slice(-4)}`
}

export function extractErrorMessage(error) {
  if (!error) return 'Unknown error'
  if (typeof error === 'string') return error
  if (error.status === 'FETCH_ERROR') {
    return 'Unable to reach Go API (/v1). Verify the backend server is running on :8080.'
  }
  if (error.data) {
    if (typeof error.data === 'string') return error.data
    if (error.data.error) {
      return typeof error.data.error === 'string'
        ? error.data.error
        : JSON.stringify(error.data.error)
    }
  }
  return error.error || `Request failed (${error.status || 'network error'})`
}

export function parseJsonSafe(raw) {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'object') return raw
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function getServerName(servers, serverId) {
  if (!serverId) return 'unknown'
  const match = servers.find((s) => s.id === serverId)
  return match ? match.name : truncateId(serverId, 12)
}
