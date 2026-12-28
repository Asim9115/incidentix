import { useState } from 'react'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorBanner } from '../components/common/ErrorBanner'
import { StatusBadge } from '../components/common/StatusBadge'
import {
  useCreateAdminUserMutation,
  useDeleteAdminServerMutation,
  useDeleteAdminUserMutation,
  useGetAdminIncidentsQuery,
  useGetAdminOverviewQuery,
  useGetAdminServersQuery,
  useGetAdminUsersQuery,
  useResolveAdminIncidentMutation,
  useRunAdminRetentionMutation,
  useUpdateAdminUserRoleMutation,
} from '../store/api/incidentixApi'
import { formatRelativeTime, formatTimestamp } from '../utils/formatters'

function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function StatCard({ label, value, detail }) {
  return (
    <div className="rounded-sm border border-line bg-surface p-4">
      <div className="text-[11px] font-medium text-fg-secondary">{label}</div>
      <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-fg">
        {value}
      </div>
      <div className="mt-1 font-mono text-[11px] text-fg-muted">{detail}</div>
    </div>
  )
}

export function AdminPage({ currentUser }) {
  const [section, setSection] = useState('users')
  const [retentionResult, setRetentionResult] = useState(null)
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newName, setNewName] = useState('')
  const [newRole, setNewRole] = useState('user')

  const overviewQuery = useGetAdminOverviewQuery()
  const usersQuery = useGetAdminUsersQuery()
  const serversQuery = useGetAdminServersQuery()
  const incidentsQuery = useGetAdminIncidentsQuery(100)

  const [createUser, { isLoading: isCreatingUser, error: createUserError }] =
    useCreateAdminUserMutation()

  const [updateRole, { isLoading: isUpdatingRole, error: roleError }] =
    useUpdateAdminUserRoleMutation()
  const [deleteUser, { isLoading: isDeletingUser, error: deleteUserError }] =
    useDeleteAdminUserMutation()
  const [deleteServer, { isLoading: isDeletingServer, error: deleteServerError }] =
    useDeleteAdminServerMutation()
  const [resolveIncident, { isLoading: isResolving, error: resolveError }] =
    useResolveAdminIncidentMutation()
  const [runRetention, { isLoading: isRunningRetention, error: retentionError }] =
    useRunAdminRetentionMutation()

  const overview = overviewQuery.data
  const users = usersQuery.data ?? []
  const servers = serversQuery.data ?? []
  const incidents = incidentsQuery.data ?? []

  const anyError =
    overviewQuery.error ||
    usersQuery.error ||
    serversQuery.error ||
    incidentsQuery.error ||
    createUserError ||
    roleError ||
    deleteUserError ||
    deleteServerError ||
    resolveError ||
    retentionError

  const handleRunRetention = async () => {
    setRetentionResult(null)
    try {
      const stats = await runRetention().unwrap()
      setRetentionResult(stats)
    } catch {
      // Handled via retentionError
    }
  }

  const handleCreateUser = async (e) => {
    e.preventDefault()
    try {
      await createUser({
        email: newEmail.trim(),
        password: newPassword,
        name: newName.trim(),
        role: newRole,
      }).unwrap()
      setNewEmail('')
      setNewPassword('')
      setNewName('')
      setNewRole('user')
    } catch {
      // Handled via createUserError
    }
  }

  const handleToggleRole = async (u) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin'
    try {
      await updateRole({ id: u.id, role: nextRole }).unwrap()
    } catch {
      // Handled via roleError
    }
  }

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Delete user "${u.email}" and ALL their servers and data?`)) {
      return
    }
    try {
      await deleteUser(u.id).unwrap()
    } catch {
      // Handled via deleteUserError
    }
  }

  const handleDeleteServer = async (srv) => {
    if (!window.confirm(`Force-delete server "${srv.name}" (${srv.owner_email})?`)) {
      return
    }
    try {
      await deleteServer(srv.id).unwrap()
    } catch {
      // Handled via deleteServerError
    }
  }

  return (
    <div className="space-y-6">
      {anyError ? <ErrorBanner error={anyError} /> : null}

      <section aria-label="Database and fleet totals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Users"
          value={overview ? overview.users : '—'}
          detail={overview ? `${overview.sessions} active sessions` : 'Loading…'}
        />
        <StatCard
          label="Servers"
          value={overview ? `${overview.online_servers} / ${overview.servers}` : '—'}
          detail="Online / registered across all users"
        />
        <StatCard
          label="Incidents"
          value={overview ? overview.open_incidents : '—'}
          detail={overview ? `${overview.incidents} total recorded` : 'Loading…'}
        />
        <StatCard
          label="PostgreSQL Size"
          value={overview ? formatBytes(overview.db_size_bytes) : '—'}
          detail={overview ? `${overview.metrics.toLocaleString()} metrics · ${overview.logs.toLocaleString()} logs` : 'Loading…'}
        />
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-surface p-4">
        <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-1.5">
          {[
            { id: 'users', label: `Users (${users.length})` },
            { id: 'servers', label: `Servers (${servers.length})` },
            { id: 'incidents', label: `Incidents (${incidents.length})` },
          ].map((tab) => {
            const active = section === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(tab.id)}
                className={`rounded-sm border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                  active
                    ? 'border-zinc-100 bg-zinc-100 font-semibold text-zinc-950'
                    : 'border-line bg-surface-inset text-fg-secondary hover:text-fg'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {retentionResult ? (
            <span role="status" className="font-mono text-[11px] text-emerald-400">
              Pruned: {retentionResult.metrics_deleted} metrics, {retentionResult.logs_deleted} logs, {retentionResult.incidents_deleted} incidents, {retentionResult.sessions_deleted} sessions
            </span>
          ) : null}
          <button
            type="button"
            disabled={isRunningRetention}
            onClick={handleRunRetention}
            className="rounded-sm border border-line-strong bg-surface-elevated px-3 py-1.5 font-mono text-xs text-fg transition-colors hover:border-zinc-500 disabled:opacity-40 cursor-pointer"
          >
            {isRunningRetention ? 'Pruning…' : 'Run DB Retention Now'}
          </button>
        </div>
      </section>

      {section === 'users' ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-2.5 rounded-sm border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="email"
              required
              aria-label="New user email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="user@company.com"
              className="rounded-sm border border-line bg-surface-inset px-3 py-1.5 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={8}
              aria-label="New user password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="rounded-sm border border-line bg-surface-inset px-3 py-1.5 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
            <input
              type="text"
              aria-label="New user display name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name (optional)"
              className="rounded-sm border border-line bg-surface-inset px-3 py-1.5 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-zinc-400 focus:outline-none"
            />
            <select
              aria-label="New user role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="rounded-sm border border-line bg-surface-inset px-3 py-1.5 font-mono text-xs text-fg focus:border-zinc-400 focus:outline-none cursor-pointer"
            >
              <option value="user">user</option>
              <option value="admin">admin</option>
            </select>
            <button
              type="submit"
              disabled={isCreatingUser || !newEmail.trim() || newPassword.length < 8}
              className="rounded-sm bg-zinc-100 px-4 py-1.5 font-mono text-xs font-semibold uppercase text-zinc-950 hover:bg-white disabled:opacity-40 cursor-pointer"
            >
              {isCreatingUser ? 'Creating…' : 'Create User'}
            </button>
          </form>

          {users.length === 0 ? (
            <EmptyState title="No users found" description="Create a user above or enable ALLOW_SIGNUP=true." />
          ) : (
            <div className="overflow-x-auto rounded-sm border border-line bg-surface">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-surface-inset font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  <th scope="col" className="px-4 py-3">User</th>
                  <th scope="col" className="px-4 py-3">Role</th>
                  <th scope="col" className="px-4 py-3">Discord</th>
                  <th scope="col" className="px-4 py-3 text-right">Servers</th>
                  <th scope="col" className="px-4 py-3 text-right">Open Inc.</th>
                  <th scope="col" className="px-4 py-3 text-right">Joined</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono text-xs">
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id
                  return (
                    <tr key={u.id} className="hover:bg-surface-elevated/60">
                      <td className="px-4 py-3">
                        <div className="font-sans font-medium text-fg">{u.email}</div>
                        <div className="text-[11px] text-fg-muted">
                          {u.name || '—'} · {u.id}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={u.role === 'admin' ? 'CRITICAL' : 'INFO'} />
                        <span className="ml-2 text-[11px] uppercase text-fg-secondary">
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-fg-secondary">
                        {u.discord_configured ? 'Configured' : '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-fg-secondary">
                        {u.server_count}
                      </td>
                      <td className={`px-4 py-3 text-right tabular-nums ${u.open_incident_count > 0 ? 'text-red-400' : 'text-fg-secondary'}`}>
                        {u.open_incident_count}
                      </td>
                      <td className="px-4 py-3 text-right text-fg-muted">
                        {formatTimestamp(u.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isSelf ? (
                          <span className="text-[11px] text-fg-muted">Current admin</span>
                        ) : (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={isUpdatingRole}
                              onClick={() => handleToggleRole(u)}
                              className="rounded-sm border border-line bg-surface-inset px-2 py-1 text-[11px] text-fg-secondary hover:border-zinc-500 hover:text-fg disabled:opacity-40 cursor-pointer"
                            >
                              {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingUser}
                              onClick={() => handleDeleteUser(u)}
                              className="rounded-sm border border-line bg-surface-inset px-2 py-1 text-[11px] text-red-400 hover:border-red-900 hover:bg-red-950/40 disabled:opacity-40 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          )}
        </div>
      ) : null}

      {section === 'servers' ? (
        servers.length === 0 ? (
          <EmptyState title="No servers registered" description="Servers across all accounts will appear here." />
        ) : (
          <div className="overflow-x-auto rounded-sm border border-line bg-surface">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-surface-inset font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  <th scope="col" className="px-4 py-3">Host</th>
                  <th scope="col" className="px-4 py-3">Owner</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Preset</th>
                  <th scope="col" className="px-4 py-3 text-right">Open Inc.</th>
                  <th scope="col" className="px-4 py-3 text-right">Last Seen</th>
                  <th scope="col" className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono text-xs">
                {servers.map((srv) => (
                  <tr key={srv.id} className="hover:bg-surface-elevated/60">
                    <td className="px-4 py-3">
                      <div className="font-sans font-medium text-fg">{srv.name}</div>
                      <div className="text-[11px] text-fg-muted">{srv.id}</div>
                    </td>
                    <td className="px-4 py-3 text-fg-secondary">{srv.owner_email}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={srv.online ? 'ONLINE' : 'OFFLINE'} />
                    </td>
                    <td className="px-4 py-3 uppercase text-fg-secondary">
                      {srv.preset} · v{srv.config_version}
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums ${srv.open_incident_count > 0 ? 'text-red-400' : 'text-fg-secondary'}`}>
                      {srv.open_incident_count}
                    </td>
                    <td className="px-4 py-3 text-right text-fg-muted">
                      {srv.last_seen_at ? formatRelativeTime(srv.last_seen_at) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={isDeletingServer}
                        onClick={() => handleDeleteServer(srv)}
                        className="rounded-sm border border-line bg-surface-inset px-2 py-1 text-[11px] text-red-400 hover:border-red-900 hover:bg-red-950/40 disabled:opacity-40 cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {section === 'incidents' ? (
        incidents.length === 0 ? (
          <EmptyState title="No incidents recorded" description="Incidents across all users will appear here." />
        ) : (
          <div className="overflow-x-auto rounded-sm border border-line bg-surface">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-surface-inset font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                  <th scope="col" className="px-4 py-3">Detected At</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Severity</th>
                  <th scope="col" className="px-4 py-3">Rule Type</th>
                  <th scope="col" className="px-4 py-3">Host</th>
                  <th scope="col" className="px-4 py-3">Owner</th>
                  <th scope="col" className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono text-xs">
                {incidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-surface-elevated/60">
                    <td className="whitespace-nowrap px-4 py-3 text-fg-secondary">
                      {formatTimestamp(inc.detected_at)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={inc.status} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={inc.severity} />
                    </td>
                    <td className="px-4 py-3 text-fg">{inc.type}</td>
                    <td className="px-4 py-3 font-sans text-fg-secondary">{inc.server_name}</td>
                    <td className="px-4 py-3 text-fg-muted">{inc.owner_email}</td>
                    <td className="px-4 py-3 text-right">
                      {inc.status !== 'solved' ? (
                        <button
                          type="button"
                          disabled={isResolving}
                          onClick={() => resolveIncident(inc.id)}
                          className="rounded-sm border border-zinc-700 bg-surface-inset px-2.5 py-0.5 text-[11px] font-medium text-emerald-400 hover:border-zinc-500 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                        >
                          Resolve
                        </button>
                      ) : (
                        <span className="text-[11px] text-fg-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  )
}
