import { createSlice } from '@reduxjs/toolkit'

const initialState = {
  activeTab: 'overview',
  selectedServerId: 'all',
  pollIntervalMs: 15000,
  logSeverityFilter: 'ALL',
  logServiceFilter: 'ALL',
  logSearchQuery: '',
  incidentSeverityFilter: 'ALL',
  incidentStatusFilter: 'ALL',
  incidentTypeFilter: 'ALL',
  incidentSearchQuery: '',
  metricsWindowSize: 40,
  queryLimit: 200,
}

const consoleSlice = createSlice({
  name: 'console',
  initialState,
  reducers: {
    setActiveTab: (state, action) => {
      state.activeTab = action.payload
    },
    setSelectedServerId: (state, action) => {
      state.selectedServerId = action.payload
    },
    setPollIntervalMs: (state, action) => {
      state.pollIntervalMs = action.payload
    },
    setLogSeverityFilter: (state, action) => {
      state.logSeverityFilter = action.payload
    },
    setLogServiceFilter: (state, action) => {
      state.logServiceFilter = action.payload
    },
    setLogSearchQuery: (state, action) => {
      state.logSearchQuery = action.payload
    },
    setIncidentSeverityFilter: (state, action) => {
      state.incidentSeverityFilter = action.payload
    },
    setIncidentStatusFilter: (state, action) => {
      state.incidentStatusFilter = action.payload
    },
    setIncidentTypeFilter: (state, action) => {
      state.incidentTypeFilter = action.payload
    },
    setIncidentSearchQuery: (state, action) => {
      state.incidentSearchQuery = action.payload
    },
    setMetricsWindowSize: (state, action) => {
      state.metricsWindowSize = action.payload
    },
    setQueryLimit: (state, action) => {
      state.queryLimit = action.payload
    },
    resetFilters: (state) => {
      state.selectedServerId = 'all'
      state.logSeverityFilter = 'ALL'
      state.logServiceFilter = 'ALL'
      state.logSearchQuery = ''
      state.incidentSeverityFilter = 'ALL'
      state.incidentStatusFilter = 'ALL'
      state.incidentTypeFilter = 'ALL'
      state.incidentSearchQuery = ''
    },
  },
})

export const {
  setActiveTab,
  setSelectedServerId,
  setPollIntervalMs,
  setLogSeverityFilter,
  setLogServiceFilter,
  setLogSearchQuery,
  setIncidentSeverityFilter,
  setIncidentStatusFilter,
  setIncidentTypeFilter,
  setIncidentSearchQuery,
  setMetricsWindowSize,
  setQueryLimit,
  resetFilters,
} = consoleSlice.actions

export default consoleSlice.reducer
