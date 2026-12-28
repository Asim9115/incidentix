import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''
const SESSION_TOKEN_KEY = 'incidentix_session_token'

export function getSessionToken() {
  try {
    return window.localStorage.getItem(SESSION_TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setSessionToken(token) {
  try {
    const trimmed = String(token || '').trim()
    if (trimmed) {
      window.localStorage.setItem(SESSION_TOKEN_KEY, trimmed)
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_KEY)
    }
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

export function clearSessionToken() {
  setSessionToken('')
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
  preset: raw.preset ?? 'standard',
  scrapeIntervalSec: raw.scrape_interval_sec ?? 10,
  cpuMax: raw.cpu_max ?? 85,
  memoryMax: raw.memory_max ?? 90,
  diskMax: raw.disk_max ?? 85,
  logWindowSec: raw.log_window_sec ?? 120,
  log4xxMax: raw.log_4xx_max ?? 20,
  log5xxMax: raw.log_5xx_max ?? 5,
  configVersion: raw.config_version ?? 1,
  discordWebhookUrl: raw.discord_webhook_url ?? '',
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
      const token = getSessionToken()
      if (token) {
        headers.set('Authorization', `Bearer ${token}`)
      }
      return headers
    },
  }),
  tagTypes: ['Profile', 'Servers', 'Metrics', 'Logs', 'Incidents', 'Admin'],
  endpoints: (builder) => ({
    getAuthOptions: builder.query({
      query: () => '/v1/auth/options',
    }),
    signup: builder.mutation({
      query: (body) => ({
        url: '/v1/auth/signup',
        method: 'POST',
        body,
      }),
    }),
    login: builder.mutation({
      query: (body) => ({
        url: '/v1/auth/login',
        method: 'POST',
        body,
      }),
    }),
    logout: builder.mutation({
      query: () => ({
        url: '/v1/auth/logout',
        method: 'POST',
      }),
    }),
    getMe: builder.query({
      query: () => '/v1/auth/me',
      transformResponse: (response) => response?.user ?? null,
      providesTags: ['Profile'],
    }),
    updateMe: builder.mutation({
      query: (body) => ({
        url: '/v1/auth/me',
        method: 'PATCH',
        body,
      }),
      transformResponse: (response) => response?.user ?? null,
      invalidatesTags: ['Profile'],
    }),
    testWebhook: builder.mutation({
      query: () => ({
        url: '/v1/auth/test-webhook',
        method: 'POST',
      }),
    }),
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
    updateServerConfig: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/v1/servers/${encodeURIComponent(id)}/config`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Servers'],
    }),
    rotateServerToken: builder.mutation({
      query: (id) => ({
        url: `/v1/servers/${encodeURIComponent(id)}/rotate-token`,
        method: 'POST',
      }),
      invalidatesTags: ['Servers'],
    }),
    deleteServer: builder.mutation({
      query: (id) => ({
        url: `/v1/servers/${encodeURIComponent(id)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Servers', 'Metrics', 'Logs', 'Incidents'],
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
      invalidatesTags: ['Incidents', 'Admin'],
    }),
    getAdminOverview: builder.query({
      query: () => '/v1/admin/overview',
      providesTags: ['Admin'],
    }),
    getAdminUsers: builder.query({
      query: () => '/v1/admin/users',
      providesTags: ['Admin'],
    }),
    createAdminUser: builder.mutation({
      query: (body) => ({
        url: '/v1/admin/users',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Admin'],
    }),
    updateAdminUserRole: builder.mutation({
      query: ({ id, role }) => ({
        url: `/v1/admin/users/${encodeURIComponent(id)}/role`,
        method: 'PATCH',
        body: { role },
      }),
      invalidatesTags: ['Admin', 'Profile'],
    }),
    deleteAdminUser: builder.mutation({
      query: (id) => ({
        url: `/v1/admin/users/${encodeURIComponent(id)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Admin'],
    }),
    getAdminServers: builder.query({
      query: () => '/v1/admin/servers',
      providesTags: ['Admin'],
    }),
    deleteAdminServer: builder.mutation({
      query: (id) => ({
        url: `/v1/admin/servers/${encodeURIComponent(id)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Admin', 'Servers'],
    }),
    getAdminIncidents: builder.query({
      query: (limit = 100) => buildQuery('/v1/admin/incidents', { limit }),
      providesTags: ['Admin'],
    }),
    resolveAdminIncident: builder.mutation({
      query: (id) => ({
        url: `/v1/admin/incidents/${encodeURIComponent(id)}/resolve`,
        method: 'POST',
      }),
      invalidatesTags: ['Admin', 'Incidents'],
    }),
    runAdminRetention: builder.mutation({
      query: () => ({
        url: '/v1/admin/retention/run',
        method: 'POST',
      }),
      invalidatesTags: ['Admin', 'Metrics', 'Logs', 'Incidents'],
    }),
  }),
})

export const {
  useGetAuthOptionsQuery,
  useSignupMutation,
  useLoginMutation,
  useLogoutMutation,
  useGetMeQuery,
  useUpdateMeMutation,
  useTestWebhookMutation,
  useGetServersQuery,
  useRegisterServerMutation,
  useUpdateServerConfigMutation,
  useRotateServerTokenMutation,
  useDeleteServerMutation,
  useGetMetricsQuery,
  useGetLogsQuery,
  useGetIncidentsQuery,
  useResolveIncidentMutation,
  useGetAdminOverviewQuery,
  useGetAdminUsersQuery,
  useCreateAdminUserMutation,
  useUpdateAdminUserRoleMutation,
  useDeleteAdminUserMutation,
  useGetAdminServersQuery,
  useDeleteAdminServerMutation,
  useGetAdminIncidentsQuery,
  useResolveAdminIncidentMutation,
  useRunAdminRetentionMutation,
} = incidentixApi
