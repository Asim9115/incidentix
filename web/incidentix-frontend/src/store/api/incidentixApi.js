import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''
const ADMIN_TOKEN_KEY = 'incidentix_admin_token'

export function getAdminToken() {
  try {
    return window.localStorage.getItem(ADMIN_TOKEN_KEY) || import.meta.env.VITE_ADMIN_API_KEY || ''
  } catch {
    return import.meta.env.VITE_ADMIN_API_KEY || ''
  }
}

export function setAdminToken(token) {
  try {
    const trimmed = String(token || '').trim()
    if (trimmed) {
      window.localStorage.setItem(ADMIN_TOKEN_KEY, trimmed)
    } else {
      window.localStorage.removeItem(ADMIN_TOKEN_KEY)
    }
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

export function clearAdminToken() {
  setAdminToken('')
}

function buildQuery(path, params = {}) {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value))
    }
  }
  const encoded = qs.toString()
  return encoded ? `${path}?${encoded}` : path
}

const normalizeServer = (raw) => ({
  id: raw.id ?? raw.ID ?? '',
  name: raw.name ?? raw.Name ?? 'unnamed',
  totalCpu: raw.total_cpu ?? raw.TotalCPU ?? 0,
  totalMemory: raw.total_ram ?? raw.total_memory ?? raw.TotalMemory ?? 0,
  totalSpace: raw.total_space ?? raw.TotalSpace ?? 0,
  lastSeenAt: raw.last_seen_at ?? null,
  online: Boolean(raw.online),
})

const normalizeMetric = (raw) => ({
  id: raw.id ?? raw.ID ?? '',
  serverId: raw.server_id ?? raw.ServerID ?? '',
  cpu: Number(raw.cpu ?? raw.CPU ?? 0),
  ram: Number(raw.ram ?? raw.RAM ?? 0),
  space: Number(raw.space ?? raw.SPACE ?? 0),
  ts: raw.ts ?? raw.TS ?? raw.timestamp ?? '',
})

const normalizeLog = (raw) => ({
  id: raw.id ?? raw.ID ?? '',
  serverId: raw.server_id ?? raw.ServerID ?? '',
  timestamp: raw.timestamp ?? raw.Timestamp ?? '',
  source: raw.source ?? raw.Source ?? '',
  service: raw.service ?? raw.Service ?? '',
  severity: (raw.severity ?? raw.Severity ?? 'info').toUpperCase(),
  message: raw.message ?? raw.Message ?? '',
  cursor: raw.cursor ?? raw.Cursor ?? '',
  data: raw.data ?? raw.Data ?? null,
})

const normalizeIncident = (raw) => ({
  id: raw.id ?? raw.ID ?? '',
  serverId: raw.server_id ?? raw.ServerID ?? '',
  timestamp: raw.timestamp ?? raw.Timestamp ?? '',
  type: raw.type ?? raw.Type ?? 'unknown',
  severity: (raw.severity ?? raw.Severity ?? 'info').toUpperCase(),
  status: (raw.status ?? 'open').toLowerCase(),
  fingerprint: raw.fingerprint ?? '',
  detectedAt: raw.detected_at ?? raw.timestamp ?? '',
  lastSeenAt: raw.last_seen_at ?? raw.timestamp ?? '',
  resolvedAt: raw.resolved_at ?? null,
  data: raw.data ?? raw.Data ?? null,
})

export const incidentixApi = createApi({
  reducerPath: 'incidentixApi',
  baseQuery: fetchBaseQuery({
    baseUrl: API_BASE_URL,
    prepareHeaders: (headers) => {
      const token = getAdminToken()
      if (token) {
        headers.set('Authorization', `Bearer ${token}`)
      }
      return headers
    },
  }),
  tagTypes: ['Servers', 'Metrics', 'Logs', 'Incidents'],
  endpoints: (builder) => ({
    getServers: builder.query({
      query: () => '/v1/servers',
      transformResponse: (response) =>
        Array.isArray(response) ? response.map(normalizeServer) : [],
      providesTags: ['Servers'],
    }),
    registerServer: builder.mutation({
      query: (body) => ({
        url: '/v1/agents/server',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Servers'],
    }),
    getMetrics: builder.query({
      query: (params = {}) =>
        buildQuery('/v1/metrics', {
          server_id: params.serverId,
          limit: params.limit ?? 200,
        }),
      transformResponse: (response) =>
        Array.isArray(response) ? response.map(normalizeMetric) : [],
      providesTags: ['Metrics'],
    }),
    getLogs: builder.query({
      query: (params = {}) =>
        buildQuery('/v1/logs', {
          server_id: params.serverId,
          limit: params.limit ?? 200,
        }),
      transformResponse: (response) =>
        Array.isArray(response) ? response.map(normalizeLog) : [],
      providesTags: ['Logs'],
    }),
    getIncidents: builder.query({
      query: (params = {}) =>
        buildQuery('/v1/incidents', {
          server_id: params.serverId,
          limit: params.limit ?? 200,
        }),
      transformResponse: (response) =>
        Array.isArray(response) ? response.map(normalizeIncident) : [],
      providesTags: ['Incidents'],
    }),
    resolveIncident: builder.mutation({
      query: (id) => ({
        url: `/v1/incidents/${encodeURIComponent(id)}/resolve`,
        method: 'POST',
      }),
      invalidatesTags: ['Incidents'],
    }),
  }),
})

export const {
  useGetServersQuery,
  useRegisterServerMutation,
  useGetMetricsQuery,
  useGetLogsQuery,
  useGetIncidentsQuery,
  useResolveIncidentMutation,
} = incidentixApi
