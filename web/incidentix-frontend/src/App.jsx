import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { ErrorBanner } from './components/common/ErrorBanner'
import { Sidebar } from './components/layout/Sidebar'
import { TopBar } from './components/layout/TopBar'
import { IncidentsPage } from './pages/IncidentsPage'
import { LogsPage } from './pages/LogsPage'
import { MetricsPage } from './pages/MetricsPage'
import { OverviewPage } from './pages/OverviewPage'
import { ServersPage } from './pages/ServersPage'
import { SettingsPage } from './pages/SettingsPage'
import {
  clearSessionToken,
  getSessionToken,
  incidentixApi,
  setSessionToken,
  useGetIncidentsQuery,
  useGetLogsQuery,
  useGetMeQuery,
  useGetMetricsQuery,
  useGetServersQuery,
  useLoginMutation,
  useLogoutMutation,
  useSignupMutation,
} from './store/api/incidentixApi'
import {
  setActiveTab,
  setPollIntervalMs,
  setQueryLimit,
  setSelectedServerId,
} from './store/slices/consoleSlice'

const EMPTY_LIST = []

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')

  const [login, { isLoading: isLoggingIn, error: loginError }] = useLoginMutation()
  const [signup, { isLoading: isSigningUp, error: signupError }] = useSignupMutation()

  const isBusy = isLoggingIn || isSigningUp
  const error = mode === 'login' ? loginError : signupError

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      const res =
        mode === 'login'
          ? await login({ email: email.trim(), password }).unwrap()
          : await signup({ email: email.trim(), password, name: name.trim() }).unwrap()
      if (res?.token) {
        onAuthenticated(res.token)
      }
    } catch {
      // Handled via RTK error
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-fg">
      <div className="w-full max-w-sm rounded-sm border border-line bg-surface p-6">
        <div className="flex items-center gap-2.5 border-b border-line pb-4">
          <div
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-xs bg-zinc-100 font-mono text-xs font-bold text-zinc-950"
          >
            IX
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-wider text-fg uppercase">
              Incidentix
            </h1>
            <p className="font-mono text-[11px] text-fg-muted">
              {mode === 'login' ? 'Sign in to console' : 'Create an account'}
            </p>
          </div>
        </div>

        <div role="tablist" aria-label="Authentication mode" className="mt-4 grid grid-cols-2 gap-1 rounded-sm border border-line bg-surface-inset p-1">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => setMode('login')}
            className={`rounded-xs py-1.5 font-mono text-xs transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-zinc-100 font-semibold text-zinc-950' : 'text-fg-secondary hover:text-fg'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => setMode('signup')}
            className={`rounded-xs py-1.5 font-mono text-xs transition-colors cursor-pointer ${
              mode === 'signup' ? 'bg-zinc-100 font-semibold text-zinc-950' : 'text-fg-secondary hover:text-fg'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'signup' ? (
            <div>
              <label htmlFor="auth-name" className="block font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="auth-email" className="block font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
          </div>

          {error ? <ErrorBanner error={error} /> : null}

          <button
            type="submit"
            disabled={isBusy || !email.trim() || password.length < 8}
            className="w-full rounded-sm bg-zinc-100 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            {isBusy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  )
}

export function App() {
  const dispatch = useDispatch()
  const [token, setToken] = useState(() => getSessionToken())
  const { activeTab, selectedServerId, pollIntervalMs, queryLimit } = useSelector(
    (state) => state.console,
  )

  const [logoutMutation] = useLogoutMutation()

  const serverParam = selectedServerId === 'all' ? '' : selectedServerId
  const queryOptions = {
    pollingInterval: pollIntervalMs > 0 ? pollIntervalMs : 0,
    skip: !token,
  }

  const meQuery = useGetMeQuery(undefined, { skip: !token })
  const serversQuery = useGetServersQuery(undefined, queryOptions)
  const metricsQuery = useGetMetricsQuery(
    { serverId: serverParam, limit: queryLimit },
    queryOptions,
  )
  const logsQuery = useGetLogsQuery(
    { serverId: serverParam, limit: queryLimit },
    queryOptions,
  )
  const incidentsQuery = useGetIncidentsQuery(
    { serverId: serverParam, limit: queryLimit },
    queryOptions,
  )

  const servers = serversQuery.data ?? EMPTY_LIST
  const allMetrics = metricsQuery.data ?? EMPTY_LIST
  const allLogs = logsQuery.data ?? EMPTY_LIST
  const allIncidents = incidentsQuery.data ?? EMPTY_LIST

  const filteredMetrics = useMemo(
    () =>
      selectedServerId === 'all'
        ? allMetrics
        : allMetrics.filter((m) => m.serverId === selectedServerId),
    [allMetrics, selectedServerId],
  )

  const filteredLogs = useMemo(
    () =>
      selectedServerId === 'all'
        ? allLogs
        : allLogs.filter((l) => l.serverId === selectedServerId),
    [allLogs, selectedServerId],
  )

  const filteredIncidents = useMemo(
    () =>
      selectedServerId === 'all'
        ? allIncidents
        : allIncidents.filter((i) => i.serverId === selectedServerId),
    [allIncidents, selectedServerId],
  )

  const openIncidentCount = useMemo(
    () => filteredIncidents.filter((i) => i.status !== 'solved').length,
    [filteredIncidents],
  )

  const handleRefresh = useCallback(() => {
    if (!token) return
    meQuery.refetch()
    serversQuery.refetch()
    metricsQuery.refetch()
    logsQuery.refetch()
    incidentsQuery.refetch()
  }, [token, meQuery, serversQuery, metricsQuery, logsQuery, incidentsQuery])

  const handleAuthenticated = (nextToken) => {
    setSessionToken(nextToken)
    setToken(nextToken)
    dispatch(incidentixApi.util.resetApiState())
  }

  const handleSignOut = useCallback(async () => {
    try {
      if (token) {
        await logoutMutation().unwrap()
      }
    } catch {
      // Clear local session regardless
    }
    clearSessionToken()
    setToken('')
    dispatch(incidentixApi.util.resetApiState())
  }, [token, logoutMutation, dispatch])

  useEffect(() => {
    if (!token) return undefined
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) {
        return
      }
      if (e.key === 'r') {
        handleRefresh()
      } else if (e.key === '/') {
        const search = document.querySelector('[data-search-input="true"]')
        if (search) {
          e.preventDefault()
          search.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [token, handleRefresh])

  const primaryError =
    meQuery.error ||
    serversQuery.error ||
    metricsQuery.error ||
    logsQuery.error ||
    incidentsQuery.error

  useEffect(() => {
    if (token && primaryError?.status === 401) {
      clearSessionToken()
      setToken('')
      dispatch(incidentixApi.util.resetApiState())
    }
  }, [token, primaryError, dispatch])

  if (!token) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />
  }

  const isFetching =
    serversQuery.isFetching ||
    metricsQuery.isFetching ||
    logsQuery.isFetching ||
    incidentsQuery.isFetching

  const apiConnected =
    !serversQuery.isError &&
    !metricsQuery.isError &&
    !logsQuery.isError &&
    !incidentsQuery.isError &&
    (serversQuery.isSuccess ||
      metricsQuery.isSuccess ||
      logsQuery.isSuccess ||
      incidentsQuery.isSuccess)

  const latestFulfilled = Math.max(
    serversQuery.fulfilledTimeStamp || 0,
    metricsQuery.fulfilledTimeStamp || 0,
    logsQuery.fulfilledTimeStamp || 0,
    incidentsQuery.fulfilledTimeStamp || 0,
  )

  const counts = {
    servers: servers.length,
    metrics: filteredMetrics.length,
    logs: filteredLogs.length,
    incidents: filteredIncidents.length,
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-fg lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-2 focus:text-xs focus:text-fg"
      >
        Skip to main content
      </a>

      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => dispatch(setActiveTab(tab))}
        counts={counts}
        openIncidentCount={openIncidentCount}
        apiConnected={apiConnected}
        isFetching={isFetching}
        user={meQuery.data}
        onSignOut={handleSignOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeTab={activeTab}
          servers={servers}
          selectedServerId={selectedServerId}
          onSelectServer={(id) => dispatch(setSelectedServerId(id))}
          pollIntervalMs={pollIntervalMs}
          onChangePollInterval={(ms) => dispatch(setPollIntervalMs(ms))}
          queryLimit={queryLimit}
          onChangeQueryLimit={(n) => dispatch(setQueryLimit(n))}
          onRefresh={handleRefresh}
          isFetching={isFetching}
          lastUpdatedAt={latestFulfilled || null}
        />

        <main id="main-content" tabIndex={-1} className="flex-1 p-5 lg:p-6 focus:outline-none">
          {primaryError ? (
            <div className="mb-5">
              <ErrorBanner error={primaryError} onRetry={handleRefresh} />
            </div>
          ) : null}

          {activeTab === 'overview' ? (
            <OverviewPage
              servers={servers}
              metrics={filteredMetrics}
              logs={filteredLogs}
              incidents={filteredIncidents}
              selectedServerId={selectedServerId}
              onNavigate={(tab) => dispatch(setActiveTab(tab))}
              onSelectServer={(id) => dispatch(setSelectedServerId(id))}
            />
          ) : null}

          {activeTab === 'servers' ? (
            <ServersPage
              servers={servers}
              metrics={allMetrics}
              incidents={allIncidents}
              onInspectServer={(id) => {
                dispatch(setSelectedServerId(id))
                dispatch(setActiveTab('metrics'))
              }}
            />
          ) : null}

          {activeTab === 'metrics' ? (
            <MetricsPage servers={servers} metrics={filteredMetrics} />
          ) : null}

          {activeTab === 'logs' ? (
            <LogsPage servers={servers} logs={filteredLogs} />
          ) : null}

          {activeTab === 'incidents' ? (
            <IncidentsPage servers={servers} incidents={filteredIncidents} />
          ) : null}

          {activeTab === 'settings' ? (
            <SettingsPage user={meQuery.data} />
          ) : null}
        </main>
      </div>
    </div>
  )
}

export default App
