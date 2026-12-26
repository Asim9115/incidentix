import { useState } from 'react'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorBanner } from '../components/common/ErrorBanner'
import { StatusBadge } from '../components/common/StatusBadge'
import { useRegisterServerMutation } from '../store/api/incidentixApi'
import { formatRelativeTime } from '../utils/formatters'

export function ServersPage({ servers, metrics, incidents, onInspectServer }) {
  const [serverName, setServerName] = useState('')
  const [copiedKey, setCopiedKey] = useState('')
  const [createdServer, setCreatedServer] = useState(null)

  const [registerServer, { isLoading: isRegistering, error: registerError }] =
    useRegisterServerMutation()

  const handleRegister = async (e) => {
    e.preventDefault()
    const trimmed = serverName.trim()
    if (!trimmed) return

    try {
      const result = await registerServer({ name: trimmed }).unwrap()
      setCreatedServer({
        name: result.name || trimmed,
        serverId: result.server_id,
        token: result.token,
      })
      setServerName('')
    } catch {
      // Handled via registerError state
    }
  }

  const copyText = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || window.location.origin).replace(/\/+$/, '')

  const envSnippet = createdServer
    ? `AUTH_TOKEN="${createdServer.token}"
SERVER_URL="${apiBaseUrl}"
SCRAPE_INTERVAL="10s"
LOG_CURSOR_PATH="/var/lib/incidentix/agent.cursor"`
    : ''

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="register-server-heading"
        className="rounded-sm border border-line bg-surface p-5"
      >
        <div className="border-b border-line pb-3">
          <h2 id="register-server-heading" className="text-xs font-semibold uppercase tracking-wider text-fg">
            Register New Server
          </h2>
          <p className="mt-1 text-xs text-fg-secondary">
            Issues a one-time bearer token via{' '}
            <code className="rounded bg-surface-inset px-1.5 py-0.5 font-mono text-[11px] text-fg">
              POST /v1/agents/server
            </code>
            . Only the SHA-256 hash is stored server-side.
          </p>
        </div>

        <form onSubmit={handleRegister} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="new-server-name" className="sr-only">
            Server hostname or name
          </label>
          <input
            id="new-server-name"
            type="text"
            value={serverName}
            onChange={(e) => setServerName(e.target.value)}
            placeholder="hostname or node name (e.g. prod-api-01)"
            className="flex-1 rounded-sm border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isRegistering || !serverName.trim()}
            className="rounded-sm bg-zinc-100 px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            {isRegistering ? 'Registering…' : 'Issue Token'}
          </button>
        </form>

        {registerError ? (
          <div className="mt-4">
            <ErrorBanner error={registerError} />
          </div>
        ) : null}

        {createdServer ? (
          <div className="mt-4 rounded-sm border border-zinc-600 bg-surface-inset p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
              <span className="font-mono text-xs font-semibold text-emerald-400">
                Registered: {createdServer.name}
              </span>
              <button
                type="button"
                onClick={() => setCreatedServer(null)}
                className="font-mono text-[11px] text-fg-secondary hover:text-fg cursor-pointer"
              >
                Dismiss
              </button>
            </div>
            <p className="mt-2.5 text-xs text-fg-secondary">
              Copy this bearer token now. It cannot be retrieved again after closing this panel.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded border border-line bg-surface p-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  Server ID
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-xs text-fg">
                  <span className="truncate">{createdServer.serverId}</span>
                  <button
                    type="button"
                    onClick={() => copyText('new-id', createdServer.serverId)}
                    className="shrink-0 rounded border border-line bg-surface-inset px-2 py-0.5 text-[10px] text-fg-secondary hover:border-line-strong hover:text-fg cursor-pointer"
                  >
                    {copiedKey === 'new-id' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <div className="rounded border border-line bg-surface p-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  Bearer Token (Shown Once)
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-xs text-fg">
                  <span className="truncate">{createdServer.token}</span>
                  <button
                    type="button"
                    onClick={() => copyText('new-tok', createdServer.token)}
                    className="shrink-0 rounded border border-line bg-surface-inset px-2 py-0.5 text-[10px] text-fg-secondary hover:border-line-strong hover:text-fg cursor-pointer"
                  >
                    {copiedKey === 'new-tok' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-3 rounded border border-line bg-surface p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  agent.env Snippet
                </span>
                <button
                  type="button"
                  onClick={() => copyText('new-env', envSnippet)}
                  className="font-mono text-[11px] text-fg-secondary hover:text-fg hover:underline cursor-pointer"
                >
                  {copiedKey === 'new-env' ? 'Copied' : 'Copy Env'}
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-fg-secondary">
                {envSnippet}
              </pre>
            </div>
            <span role="status" aria-live="polite" className="sr-only">
              {copiedKey ? 'Copied to clipboard' : ''}
            </span>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="host-inventory-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="host-inventory-heading" className="text-xs font-semibold uppercase tracking-wider text-fg-secondary">
            Host Inventory ({servers.length})
          </h2>
        </div>

        {servers.length === 0 ? (
          <EmptyState
            title="No hosts in database"
            description="Submit a server name above to register your first host."
          />
        ) : (
          <div className="overflow-x-auto rounded-sm border border-line bg-surface">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-surface-inset font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  <th scope="col" className="px-4 py-3">Name</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Server ID</th>
                  <th scope="col" className="px-4 py-3 text-right">Samples</th>
                  <th scope="col" className="px-4 py-3 text-right">Open Incidents</th>
                  <th scope="col" className="px-4 py-3 text-right">Last Seen</th>
                  <th scope="col" className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono text-xs">
                {servers.map((srv) => {
                  const srvMetrics = metrics.filter((m) => m.serverId === srv.id)
                  const openIncidents = incidents.filter(
                    (i) => i.serverId === srv.id && i.status !== 'solved',
                  )
                  const lastSeen = srv.lastSeenAt || srvMetrics[0]?.ts

                  return (
                    <tr key={srv.id} className="transition-colors hover:bg-surface-elevated/60">
                      <td className="px-4 py-3 font-sans font-medium text-fg">
                        {srv.name}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={srv.online ? 'ONLINE' : 'OFFLINE'} />
                      </td>
                      <td className="px-4 py-3 text-fg-muted">{srv.id}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-fg-secondary">
                        {srvMetrics.length}
                      </td>
                      <td className={`px-4 py-3 text-right tabular-nums ${openIncidents.length > 0 ? 'text-red-400 font-medium' : 'text-fg-secondary'}`}>
                        {openIncidents.length}
                      </td>
                      <td className="px-4 py-3 text-right text-fg-muted">
                        {lastSeen ? formatRelativeTime(lastSeen) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectServer(srv.id)}
                          className="rounded-sm border border-line bg-surface-inset px-2.5 py-1 text-[11px] text-fg-secondary transition-colors hover:border-zinc-500 hover:text-fg cursor-pointer"
                        >
                          Telemetry
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
