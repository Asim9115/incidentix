import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { expireSession, markRefreshed } from '../slices/consoleSlice';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  timeout: 15000,
  prepareHeaders: (headers, { getState }) => {
    const token = getState()?.console?.token;
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

async function baseQueryWithAuthHandling(args, api, extraOptions) {
  const result = await rawBaseQuery(args, api, extraOptions);
  const url = typeof args === 'string' ? args : args?.url || '';
  const isPublicAuth =
    url.startsWith('/v1/auth/login') ||
    url.startsWith('/v1/auth/signup') ||
    url.startsWith('/v1/auth/options');

  if (result.error?.status === 401 && !isPublicAuth) {
    api.dispatch(
      expireSession('Your authentication token expired or was invalidated. Sign in again.')
    );
  }
  return result;
}

export const incidentixApi = createApi({
  reducerPath: 'incidentixApi',
  baseQuery: baseQueryWithAuthHandling,
  keepUnusedDataFor: 30,
  refetchOnFocus: true,
  refetchOnReconnect: true,
  tagTypes: ['Me', 'Servers', 'Metrics', 'Logs', 'Incidents', 'Admin'],
  endpoints: (builder) => ({
    getHealth: builder.query({
      query: () => '/healthz',
    }),
    getAuthOptions: builder.query({
      query: () => '/v1/auth/options',
      transformResponse: (res) => ({
        signup_enabled: Boolean(res?.signup_enabled),
      }),
    }),
    login: builder.mutation({
      query: (body) => ({
        url: '/v1/auth/login',
        method: 'POST',
        body,
      }),
    }),
    signup: builder.mutation({
      query: (body) => ({
        url: '/v1/auth/signup',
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
      providesTags: ['Me'],
    }),
    updateMe: builder.mutation({
      query: (body) => ({
        url: '/v1/auth/me',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Me'],
    }),
    testWebhook: builder.mutation({
      query: () => ({
        url: '/v1/auth/test-webhook',
        method: 'POST',
      }),
    }),
    getServers: builder.query({
      query: () => '/v1/servers',
      transformResponse: (res) => (Array.isArray(res) ? res : []),
      providesTags: ['Servers'],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(markRefreshed());
        } catch {
          // Handled per-component by RTK Query error state
        }
      },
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
      query: ({ serverId, ...body }) => ({
        url: `/v1/servers/${encodeURIComponent(serverId)}/config`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Servers'],
    }),
    rotateServerToken: builder.mutation({
      query: (serverId) => ({
        url: `/v1/servers/${encodeURIComponent(serverId)}/rotate-token`,
        method: 'POST',
      }),
      invalidatesTags: ['Servers'],
    }),
    deleteServer: builder.mutation({
      query: (serverId) => ({
        url: `/v1/servers/${encodeURIComponent(serverId)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Servers', 'Metrics', 'Logs', 'Incidents'],
    }),
    getMetrics: builder.query({
      query: ({ serverId, from, to, limit = 200 } = {}) => {
        const params = new URLSearchParams();
        if (serverId) params.set('server_id', serverId);
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        if (limit) params.set('limit', String(limit));
        const qs = params.toString();
        return `/v1/metrics${qs ? `?${qs}` : ''}`;
      },
      transformResponse: (res) => (Array.isArray(res) ? res : []),
      providesTags: ['Metrics'],
    }),
    getLogs: builder.query({
      query: ({ serverId, severity, service, q, before, limit = 100 } = {}) => {
        const params = new URLSearchParams();
        if (serverId) params.set('server_id', serverId);
        if (severity) params.set('severity', severity);
        if (service) params.set('service', service);
        if (q) params.set('q', q);
        if (before) params.set('before', before);
        if (limit) params.set('limit', String(limit));
        const qs = params.toString();
        return `/v1/logs${qs ? `?${qs}` : ''}`;
      },
      transformResponse: (res) => (Array.isArray(res) ? res : []),
      providesTags: ['Logs'],
    }),
    getIncidents: builder.query({
      query: ({ serverId, status, severity, limit = 100 } = {}) => {
        const params = new URLSearchParams();
        if (serverId) params.set('server_id', serverId);
        if (status) params.set('status', status);
        if (severity) params.set('severity', severity);
        if (limit) params.set('limit', String(limit));
        const qs = params.toString();
        return `/v1/incidents${qs ? `?${qs}` : ''}`;
      },
      transformResponse: (res) => (Array.isArray(res) ? res : []),
      providesTags: ['Incidents'],
    }),
    getIncidentById: builder.query({
      query: (incidentId) => `/v1/incidents/${encodeURIComponent(incidentId)}`,
      providesTags: (_res, _err, id) => [{ type: 'Incidents', id }],
    }),
    resolveIncident: builder.mutation({
      query: (incidentId) => ({
        url: `/v1/incidents/${encodeURIComponent(incidentId)}/resolve`,
        method: 'POST',
      }),
      invalidatesTags: (_res, _err, id) => [
        'Incidents',
        { type: 'Incidents', id },
      ],
    }),
    adminGetOverview: builder.query({
      query: () => '/v1/admin/overview',
      providesTags: ['Admin'],
    }),
    adminGetUsers: builder.query({
      query: () => '/v1/admin/users',
      transformResponse: (res) => (Array.isArray(res) ? res : []),
      providesTags: ['Admin'],
    }),
    adminCreateUser: builder.mutation({
      query: (body) => ({
        url: '/v1/admin/users',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Admin'],
    }),
    adminUpdateUserRole: builder.mutation({
      query: ({ userId, role }) => ({
        url: `/v1/admin/users/${encodeURIComponent(userId)}/role`,
        method: 'PATCH',
        body: { role },
      }),
      invalidatesTags: ['Admin'],
    }),
    adminDeleteUser: builder.mutation({
      query: (userId) => ({
        url: `/v1/admin/users/${encodeURIComponent(userId)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Admin'],
    }),
    adminGetServers: builder.query({
      query: () => '/v1/admin/servers',
      transformResponse: (res) => (Array.isArray(res) ? res : []),
      providesTags: ['Admin', 'Servers'],
    }),
    adminDeleteServer: builder.mutation({
      query: (serverId) => ({
        url: `/v1/admin/servers/${encodeURIComponent(serverId)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Admin', 'Servers'],
    }),
    adminGetIncidents: builder.query({
      query: (limit = 200) => `/v1/admin/incidents?limit=${limit}`,
      transformResponse: (res) => (Array.isArray(res) ? res : []),
      providesTags: ['Admin', 'Incidents'],
    }),
    adminResolveIncident: builder.mutation({
      query: (incidentId) => ({
        url: `/v1/admin/incidents/${encodeURIComponent(incidentId)}/resolve`,
        method: 'POST',
      }),
      invalidatesTags: ['Admin', 'Incidents'],
    }),
    adminRunRetention: builder.mutation({
      query: () => ({
        url: '/v1/admin/retention/run',
        method: 'POST',
      }),
      invalidatesTags: ['Admin'],
    }),
  }),
});

export const {
  useGetHealthQuery,
  useGetAuthOptionsQuery,
  useLoginMutation,
  useSignupMutation,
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
  useLazyGetLogsQuery,
  useGetLogsQuery,
  useGetIncidentsQuery,
  useGetIncidentByIdQuery,
  useResolveIncidentMutation,
  useAdminGetOverviewQuery,
  useAdminGetUsersQuery,
  useAdminCreateUserMutation,
  useAdminUpdateUserRoleMutation,
  useAdminDeleteUserMutation,
  useAdminGetServersQuery,
  useAdminDeleteServerMutation,
  useAdminGetIncidentsQuery,
  useAdminResolveIncidentMutation,
  useAdminRunRetentionMutation,
} = incidentixApi;
