import { Fragment, useState } from 'react'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorBanner } from '../components/common/ErrorBanner'
import { StatusBadge } from '../components/common/StatusBadge'
import {
  useDeleteServerMutation,
  useRegisterServerMutation,
  useRotateServerTokenMutation,
  useUpdateServerConfigMutation,
} from '../store/api/incidentixApi'
import { formatRelativeTime } from '../utils/formatters'

const PRESET_CONFIGS = {
  standard: {
    scrapeIntervalSec: 10,
    cpuMax: 85,
    memoryMax: 90,
    diskMax: 85,
    logWindowSec: 120,
    log4xxMax: 20,
    log5xxMax: 5,
  },
  strict: {
    scrapeIntervalSec: 10,
    cpuMax: 75,
    memoryMax: 85,
    diskMax: 80,
    logWindowSec: 120,
    log4xxMax: 10,
    log5xxMax: 3,
  },
  relaxed: {
    scrapeIntervalSec: 15,
    cpuMax: 95,
    memoryMax: 95,
    diskMax: 90,
    logWindowSec: 300,
    log4xxMax: 50,
    log5xxMax: 15,
  },
}

const PRESETS = ['standard', 'strict', 'relaxed', 'custom']

function ThresholdFields({ prefix, values, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
      <div>
        <label htmlFor={`${prefix}-cpu`} className="block font-mono text-[10px] uppercase text-fg-muted">
          CPU %
        </label>
        <input
          id={`${prefix}-cpu`}
          type="number"
          min={1}
          max={100}
          value={values.cpuMax}
          onChange={(e) => onChange({ ...values, preset: 'custom', cpuMax: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-ram`} className="block font-mono text-[10px] uppercase text-fg-muted">
          RAM %
        </label>
        <input
          id={`${prefix}-ram`}
          type="number"
          min={1}
          max={100}
          value={values.memoryMax}
          onChange={(e) => onChange({ ...values, preset: 'custom', memoryMax: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-disk`} className="block font-mono text-[10px] uppercase text-fg-muted">
          Disk %
        </label>
        <input
          id={`${prefix}-disk`}
          type="number"
          min={1}
          max={100}
          value={values.diskMax}
          onChange={(e) => onChange({ ...values, preset: 'custom', diskMax: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-5xx`} className="block font-mono text-[10px] uppercase text-fg-muted">
          5xx Limit
        </label>
        <input
          id={`${prefix}-5xx`}
          type="number"
          min={1}
          value={values.log5xxMax}
          onChange={(e) => onChange({ ...values, preset: 'custom', log5xxMax: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-4xx`} className="block font-mono text-[10px] uppercase text-fg-muted">
          4xx Limit
        </label>
        <input
          id={`${prefix}-4xx`}
          type="number"
          min={1}
          value={values.log4xxMax}
          onChange={(e) => onChange({ ...values, preset: 'custom', log4xxMax: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-win`} className="block font-mono text-[10px] uppercase text-fg-muted">
          Window (s)
        </label>
        <input
          id={`${prefix}-win`}
          type="number"
          min={10}
          max={3600}
          value={values.logWindowSec}
          onChange={(e) => onChange({ ...values, preset: 'custom', logWindowSec: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-int`} className="block font-mono text-[10px] uppercase text-fg-muted">
          Scrape (s)
        </label>
        <input
          id={`${prefix}-int`}
          type="number"
          min={5}
          max={3600}
          value={values.scrapeIntervalSec}
          onChange={(e) => onChange({ ...values, preset: 'custom', scrapeIntervalSec: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line bg-surface-inset px-2.5 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none"
        />
      </div>
    </div>
  )
}

function toConfigPayload(values) {
  return {
    preset: values.preset,
    scrape_interval_sec: Number(values.scrapeIntervalSec),
    cpu_max: Number(values.cpuMax),
    memory_max: Number(values.memoryMax),
    disk_max: Number(values.diskMax),
    log_window_sec: Number(values.logWindowSec),
    log_4xx_max: Number(values.log4xxMax),
    log_5xx_max: Number(values.log5xxMax),
  }
}

export function ServersPage({ servers, metrics, incidents, onInspectServer }) {
  const [serverName, setServerName] = useState('')
  const [createConfig, setCreateConfig] = useState({
    preset: 'standard',
    ...PRESET_CONFIGS.standard,
  })
  const [copiedKey, setCopiedKey] = useState('')
  const [issuedTokenInfo, setIssuedTokenInfo] = useState(null)
  const [editingServerId, setEditingServerId] = useState(null)
  const [editConfig, setEditConfig] = useState(null)

  const [registerServer, { isLoading: isRegistering, error: registerError }] =
    useRegisterServerMutation()
  const [updateServerConfig, { isLoading: isUpdating, error: updateError }] =
    useUpdateServerConfigMutation()
  const [rotateServerToken, { isLoading: isRotating, error: rotateError }] =
    useRotateServerTokenMutation()
  const [deleteServer, { isLoading: isDeleting, error: deleteError }] =
    useDeleteServerMutation()

  const applyPreset = (setter, current, preset) => {
    if (preset === 'custom') {
      setter({ ...current, preset: 'custom' })
      return
    }
    setter({ preset, ...PRESET_CONFIGS[preset] })
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    const trimmed = serverName.trim()
    if (!trimmed) return

    try {
      const result = await registerServer({
        name: trimmed,
        ...toConfigPayload(createConfig),
      }).unwrap()
      setIssuedTokenInfo({
        label: 'Server Registered',
        name: result.name || trimmed,
        serverId: result.server_id,
        token: result.token,
      })
      setServerName('')
    } catch {
      // Handled via registerError
    }
  }

  const startEditing = (srv) => {
    if (editingServerId === srv.id) {
      setEditingServerId(null)
      setEditConfig(null)
      return
    }
    setEditingServerId(srv.id)
    setEditConfig({
      preset: srv.preset || 'standard',
      scrapeIntervalSec: srv.scrapeIntervalSec,
      cpuMax: srv.cpuMax,
      memoryMax: srv.memoryMax,
      diskMax: srv.diskMax,
      logWindowSec: srv.logWindowSec,
      log4xxMax: srv.log4xxMax,
      log5xxMax: srv.log5xxMax,
    })
  }

  const handleSaveConfig = async (id) => {
    try {
      await updateServerConfig({ id, ...toConfigPayload(editConfig) }).unwrap()
      setEditingServerId(null)
      setEditConfig(null)
    } catch {
      // Handled via updateError
    }
  }

  const handleRotateToken = async (srv) => {
    try {
      const res = await rotateServerToken(srv.id).unwrap()
      setIssuedTokenInfo({
        label: 'Token Rotated',
        name: srv.name,
        serverId: res.server_id,
        token: res.token,
      })
    } catch {
      // Handled via rotateError
    }
  }

  const handleDelete = async (srv) => {
    if (!window.confirm(`Delete server "${srv.name}" and all its metrics, logs, and incidents?`)) {
      return
    }
    try {
      await deleteServer(srv.id).unwrap()
      if (editingServerId === srv.id) {
        setEditingServerId(null)
        setEditConfig(null)
      }
    } catch {
      // Handled via deleteError
    }
  }

  const copyText = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || window.location.origin).replace(/\/+$/, '')

  const envSnippet = issuedTokenInfo
    ? `AUTH_TOKEN="${issuedTokenInfo.token}"
SERVER_URL="${apiBaseUrl}"
LOG_UNIT="your-app.service"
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
            Pick a threshold template or customize values. Your agent only needs <code className="font-mono text-fg">AUTH_TOKEN</code> and <code className="font-mono text-fg">SERVER_URL</code>.
          </p>
        </div>

        <form onSubmit={handleRegister} className="mt-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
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
          </div>

          <div className="space-y-3 rounded-sm border border-line bg-surface-inset p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-fg-muted">
                Alert Threshold Template
              </span>
              <div role="group" aria-label="Threshold presets" className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => {
                  const active = createConfig.preset === p
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyPreset(setCreateConfig, createConfig, p)}
                      className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase transition-colors cursor-pointer ${
                        active
                          ? 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                          : 'border-line bg-surface text-fg-secondary hover:border-line-strong hover:text-fg'
                      }`}
                    >
                      {p}
                    </button>
                  )
                })}
              </div>
            </div>

            <ThresholdFields
              prefix="create"
              values={createConfig}
              onChange={setCreateConfig}
            />
          </div>
        </form>

        {registerError ? (
          <div className="mt-4">
            <ErrorBanner error={registerError} />
          </div>
        ) : null}

        {issuedTokenInfo ? (
          <div className="mt-4 rounded-sm border border-zinc-600 bg-surface-inset p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
              <span className="font-mono text-xs font-semibold text-emerald-400">
                {issuedTokenInfo.label}: {issuedTokenInfo.name}
              </span>
              <button
                type="button"
                onClick={() => setIssuedTokenInfo(null)}
                className="font-mono text-[11px] text-fg-secondary hover:text-fg cursor-pointer"
              >
                Dismiss
              </button>
            </div>
            <p className="mt-2.5 text-xs text-fg-secondary">
              Copy this bearer token now. Only its SHA-256 hash is stored and it cannot be retrieved again.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded border border-line bg-surface p-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  Server ID
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-xs text-fg">
                  <span className="truncate">{issuedTokenInfo.serverId}</span>
                  <button
                    type="button"
                    onClick={() => copyText('new-id', issuedTokenInfo.serverId)}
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
                  <span className="truncate">{issuedTokenInfo.token}</span>
                  <button
                    type="button"
                    onClick={() => copyText('new-tok', issuedTokenInfo.token)}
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

      {updateError ? <ErrorBanner error={updateError} /> : null}
      {rotateError ? <ErrorBanner error={rotateError} /> : null}
      {deleteError ? <ErrorBanner error={deleteError} /> : null}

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
                  <th scope="col" className="px-4 py-3">Preset</th>
                  <th scope="col" className="px-4 py-3 text-right">Samples</th>
                  <th scope="col" className="px-4 py-3 text-right">Open Incidents</th>
                  <th scope="col" className="px-4 py-3 text-right">Last Seen</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono text-xs">
                {servers.map((srv) => {
                  const srvMetrics = metrics.filter((m) => m.serverId === srv.id)
                  const openIncidents = incidents.filter(
                    (i) => i.serverId === srv.id && i.status !== 'solved',
                  )
                  const lastSeen = srv.lastSeenAt || srvMetrics[0]?.ts
                  const isEditing = editingServerId === srv.id

                  return (
                    <Fragment key={srv.id}>
                      <tr className="transition-colors hover:bg-surface-elevated/60">
                        <td className="px-4 py-3">
                          <div className="font-sans font-medium text-fg">{srv.name}</div>
                          <div className="text-[11px] text-fg-muted">{srv.id}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={srv.online ? 'ONLINE' : 'OFFLINE'} />
                        </td>
                        <td className="px-4 py-3 text-fg-secondary uppercase">
                          {srv.preset} · v{srv.configVersion}
                        </td>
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
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onInspectServer(srv.id)}
                              className="rounded-sm border border-line bg-surface-inset px-2 py-1 text-[11px] text-fg-secondary transition-colors hover:border-zinc-500 hover:text-fg cursor-pointer"
                            >
                              Telemetry
                            </button>
                            <button
                              type="button"
                              aria-expanded={isEditing}
                              onClick={() => startEditing(srv)}
                              className="rounded-sm border border-line bg-surface-inset px-2 py-1 text-[11px] text-fg-secondary transition-colors hover:border-zinc-500 hover:text-fg cursor-pointer"
                            >
                              {isEditing ? 'Close' : 'Config'}
                            </button>
                            <button
                              type="button"
                              disabled={isRotating}
                              onClick={() => handleRotateToken(srv)}
                              className="rounded-sm border border-line bg-surface-inset px-2 py-1 text-[11px] text-fg-secondary transition-colors hover:border-zinc-500 hover:text-fg disabled:opacity-40 cursor-pointer"
                            >
                              Rotate
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDelete(srv)}
                              className="rounded-sm border border-line bg-surface-inset px-2 py-1 text-[11px] text-red-400 transition-colors hover:border-red-900 hover:bg-red-950/40 disabled:opacity-40 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isEditing && editConfig ? (
                        <tr className="bg-surface-inset">
                          <td colSpan={7} className="border-t border-line p-4">
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono text-[11px] uppercase tracking-wider text-fg-secondary">
                                  Edit Thresholds · {srv.name}
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {PRESETS.map((p) => {
                                    const active = editConfig.preset === p
                                    return (
                                      <button
                                        key={p}
                                        type="button"
                                        onClick={() => applyPreset(setEditConfig, editConfig, p)}
                                        className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase cursor-pointer ${
                                          active
                                            ? 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                                            : 'border-line bg-surface text-fg-secondary hover:text-fg'
                                        }`}
                                      >
                                        {p}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>

                              <ThresholdFields
                                prefix={`edit-${srv.id}`}
                                values={editConfig}
                                onChange={setEditConfig}
                              />

                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingServerId(null)
                                    setEditConfig(null)
                                  }}
                                  className="rounded-sm border border-line bg-surface px-3 py-1.5 font-mono text-[11px] text-fg-secondary hover:text-fg cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => handleSaveConfig(srv.id)}
                                  className="rounded-sm bg-zinc-100 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase text-zinc-950 hover:bg-white disabled:opacity-40 cursor-pointer"
                                >
                                  {isUpdating ? 'Saving…' : 'Save Config'}
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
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
