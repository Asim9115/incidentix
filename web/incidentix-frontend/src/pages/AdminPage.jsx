import {
  AlertOctagon,
  CheckCircle2,
  Database,
  Plus,
  Server,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  useAdminCreateUserMutation,
  useAdminDeleteServerMutation,
  useAdminDeleteUserMutation,
  useAdminGetIncidentsQuery,
  useAdminGetOverviewQuery,
  useAdminGetServersQuery,
  useAdminGetUsersQuery,
  useAdminResolveIncidentMutation,
  useAdminRunRetentionMutation,
  useAdminUpdateUserRoleMutation,
} from '../store/api/incidentixApi';
import { pushToast } from '../store/slices/toastSlice';
import { formatApiError, formatBytes, formatTime } from '../utils/formatters';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardGridSkeleton,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorBanner,
  Input,
  MetricCard,
  Select,
  StatusBadge,
  Table,
  TableContainer,
  TableHead,
  TableSkeleton,
} from '../components/ui';

export function AdminPage({ currentUserId }) {
  const dispatch = useDispatch();
  const [section, setSection] = useState('users');

  const overviewQ = useAdminGetOverviewQuery(undefined, { pollingInterval: 10000 });
  const usersQ = useAdminGetUsersQuery();
  const serversQ = useAdminGetServersQuery(undefined, { pollingInterval: 10000 });
  const incidentsQ = useAdminGetIncidentsQuery(200);

  const [createUser, { isLoading: isCreatingUser }] = useAdminCreateUserMutation();
  const [updateRole] = useAdminUpdateUserRoleMutation();
  const [deleteUser, { isLoading: isDeletingUser }] = useAdminDeleteUserMutation();
  const [deleteServer, { isLoading: isDeletingServer }] = useAdminDeleteServerMutation();
  const [resolveIncident, { isLoading: isResolving }] = useAdminResolveIncidentMutation();
  const [runRetention, { isLoading: isPruning }] = useAdminRunRetentionMutation();

  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('user');
  const [createErr, setCreateErr] = useState('');

  const [confirmUserDelete, setConfirmUserDelete] = useState(null);
  const [confirmServerDelete, setConfirmServerDelete] = useState(null);
  const [confirmRetention, setConfirmRetention] = useState(false);

  const overview = overviewQ.data;
  const users = usersQ.data || [];
  const servers = serversQ.data || [];
  const incidents = incidentsQ.data || [];

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateErr('');
    try {
      await createUser({
        email: newEmail.trim(),
        password: newPassword,
        name: newName.trim(),
        role: newRole,
      }).unwrap();
      setCreateOpen(false);
      setNewEmail('');
      setNewPassword('');
      setNewName('');
      setNewRole('user');
      dispatch(pushToast({ type: 'success', title: 'User account provisioned' }));
    } catch (err) {
      setCreateErr(formatApiError(err, 'Failed to create user.'));
    }
  };

  const handleRoleToggle = async (u) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await updateRole({ userId: u.id, role: nextRole }).unwrap();
      dispatch(
        pushToast({
          type: 'success',
          title: `Updated ${u.email} role to ${nextRole}`,
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Role update failed',
          description: formatApiError(err),
        })
      );
    }
  };

  const handleDeleteUser = async () => {
    if (!confirmUserDelete) return;
    try {
      await deleteUser(confirmUserDelete.id).unwrap();
      dispatch(pushToast({ type: 'success', title: `Deleted ${confirmUserDelete.email}` }));
      setConfirmUserDelete(null);
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Could not delete user',
          description: formatApiError(err),
        })
      );
    }
  };

  const handleDeleteServer = async () => {
    if (!confirmServerDelete) return;
    try {
      await deleteServer(confirmServerDelete.id).unwrap();
      dispatch(pushToast({ type: 'success', title: `Deleted ${confirmServerDelete.name}` }));
      setConfirmServerDelete(null);
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Could not delete server',
          description: formatApiError(err),
        })
      );
    }
  };

  const handleResolveIncident = async (id) => {
    try {
      await resolveIncident(id).unwrap();
      dispatch(pushToast({ type: 'success', title: 'Incident resolved' }));
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Failed to resolve incident',
          description: formatApiError(err),
        })
      );
    }
  };

  const handleRetention = async () => {
    try {
      const res = await runRetention().unwrap();
      setConfirmRetention(false);
      dispatch(
        pushToast({
          type: 'success',
          title: 'Retention sweep complete',
          description: `Pruned ${res.metrics_deleted} metrics, ${res.logs_deleted} logs, ${res.incidents_deleted} incidents, ${res.sessions_deleted} sessions.`,
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Retention sweep failed',
          description: formatApiError(err),
        })
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Database & Fleet Overview */}
      {overviewQ.isLoading ? (
        <CardGridSkeleton count={4} />
      ) : overviewQ.isError ? (
        <ErrorBanner
          title="Admin overview unavailable"
          message={formatApiError(overviewQ.error)}
          onRetry={overviewQ.refetch}
        />
      ) : (
        overview && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Total Users / Sessions"
              value={overview.users}
              subvalue={`${overview.sessions} active bearer sessions`}
              icon={Users}
            />
            <MetricCard
              label="All Servers"
              value={overview.servers}
              subvalue={`${overview.online_servers} online`}
              icon={Server}
            />
            <MetricCard
              label="All Incidents"
              value={overview.incidents}
              subvalue={`${overview.open_incidents} open`}
              statusTone={overview.open_incidents > 0 ? 'warning' : 'neutral'}
              icon={AlertOctagon}
            />
            <MetricCard
              label="Postgres Storage"
              value={formatBytes(overview.db_size_bytes)}
              subvalue={`${overview.metrics} metrics · ${overview.logs} logs`}
              icon={Database}
            />
          </div>
        )
      )}

      {/* Action Tabs + Maintenance Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Admin sections"
          className="inline-flex rounded-md border border-zinc-800 bg-[#0d0d0f] p-0.5"
        >
          {[
            { id: 'users', label: `Users (${users.length})` },
            { id: 'servers', label: `Servers (${servers.length})` },
            { id: 'incidents', label: `Incidents (${incidents.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={section === tab.id}
              onClick={() => setSection(tab.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium cursor-pointer ${
                section === tab.id
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmRetention(true)}
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            Run Retention Prune
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Create User
          </Button>
        </div>
      </div>

      {/* Users Table */}
      {section === 'users' && (
        <Card>
          <CardHeader>
            <CardTitle>User Accounts</CardTitle>
            <CardDescription>Provision operators and manage admin privileges</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {usersQ.isLoading ? (
              <div className="p-4">
                <TableSkeleton rows={5} cols={6} />
              </div>
            ) : usersQ.isError ? (
              <div className="p-4">
                <ErrorBanner
                  title="Failed to load users"
                  message={formatApiError(usersQ.error)}
                  onRetry={usersQ.refetch}
                />
              </div>
            ) : users.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No users found" />
              </div>
            ) : (
              <TableContainer className="border-0 rounded-none">
                <Table>
                  <TableHead>
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5">User</th>
                      <th scope="col" className="px-3.5 py-2.5">Role</th>
                      <th scope="col" className="px-3.5 py-2.5">Discord</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Servers</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Open Inc</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </TableHead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {users.map((u) => {
                      const isSelf = u.id === currentUserId;
                      return (
                        <tr key={u.id} className="hover:bg-zinc-900/40">
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium text-zinc-100">
                              {u.name || '—'}
                            </div>
                            <div className="font-mono text-[11px] text-zinc-500">
                              {u.email}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <StatusBadge value={u.role} />
                          </td>
                          <td className="px-3.5 py-2.5 text-zinc-400">
                            {u.discord_configured ? 'Configured' : 'Not set'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-zinc-200 tabular-nums">
                            {u.server_count}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-zinc-200 tabular-nums">
                            {u.open_incident_count}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                size="xs"
                                disabled={isSelf}
                                onClick={() => handleRoleToggle(u)}
                              >
                                {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                disabled={isSelf}
                                aria-label={`Delete user ${u.email}`}
                                className="text-red-400 hover:text-red-300"
                                onClick={() => setConfirmUserDelete(u)}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Admin Servers Table */}
      {section === 'servers' && (
        <Card>
          <CardHeader>
            <CardTitle>All Workspace Servers</CardTitle>
            <CardDescription>Global view across all account owners</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {serversQ.isLoading ? (
              <div className="p-4">
                <TableSkeleton rows={5} cols={5} />
              </div>
            ) : serversQ.isError ? (
              <div className="p-4">
                <ErrorBanner
                  title="Failed to load global servers"
                  message={formatApiError(serversQ.error)}
                  onRetry={serversQ.refetch}
                />
              </div>
            ) : servers.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No registered servers across workspace" />
              </div>
            ) : (
              <TableContainer className="border-0 rounded-none">
                <Table>
                  <TableHead>
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5">Server</th>
                      <th scope="col" className="px-3.5 py-2.5">Owner</th>
                      <th scope="col" className="px-3.5 py-2.5">Status</th>
                      <th scope="col" className="px-3.5 py-2.5">Preset</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Open Inc</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </TableHead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {servers.map((srv) => (
                      <tr key={srv.id} className="hover:bg-zinc-900/40">
                        <td className="px-3.5 py-2.5 font-medium text-zinc-100">
                          {srv.name}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-400">
                          {srv.owner_email}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge value={srv.online ? 'online' : 'offline'} />
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-400">
                          {srv.preset} (v{srv.config_version})
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-zinc-200 tabular-nums">
                          {srv.open_incident_count}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Delete server ${srv.name}`}
                            className="text-red-400 hover:text-red-300"
                            onClick={() => setConfirmServerDelete(srv)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Admin Incidents Table */}
      {section === 'incidents' && (
        <Card>
          <CardHeader>
            <CardTitle>All Workspace Incidents</CardTitle>
            <CardDescription>Global incident feed across all accounts</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {incidentsQ.isLoading ? (
              <div className="p-4">
                <TableSkeleton rows={5} cols={5} />
              </div>
            ) : incidentsQ.isError ? (
              <div className="p-4">
                <ErrorBanner
                  title="Failed to load global incidents"
                  message={formatApiError(incidentsQ.error)}
                  onRetry={incidentsQ.refetch}
                />
              </div>
            ) : incidents.length === 0 ? (
              <div className="p-4">
                <EmptyState icon={CheckCircle2} title="No incidents in workspace" />
              </div>
            ) : (
              <TableContainer className="border-0 rounded-none">
                <Table>
                  <TableHead>
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5">Type</th>
                      <th scope="col" className="px-3.5 py-2.5">Server / Owner</th>
                      <th scope="col" className="px-3.5 py-2.5">Severity</th>
                      <th scope="col" className="px-3.5 py-2.5">Status</th>
                      <th scope="col" className="px-3.5 py-2.5">Detected</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Action</th>
                    </tr>
                  </TableHead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {incidents.map((inc) => (
                      <tr key={inc.id} className="hover:bg-zinc-900/40">
                        <td className="px-3.5 py-2.5 font-mono text-zinc-100">
                          {inc.type}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="text-zinc-200">{inc.server_name}</div>
                          <div className="font-mono text-[10px] text-zinc-500">
                            {inc.owner_email}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge value={inc.severity} />
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge value={inc.status} />
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-400">
                          {formatTime(inc.detected_at)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {inc.status !== 'solved' ? (
                            <Button
                              variant="secondary"
                              size="xs"
                              disabled={isResolving}
                              onClick={() => handleResolveIncident(inc.id)}
                            >
                              Resolve
                            </Button>
                          ) : (
                            <span className="text-[11px] text-zinc-500">Resolved</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create User Modal */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision User Account"
        description="Creates an account immediately regardless of ALLOW_SIGNUP."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />
          <Input
            label="Initial Password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="8 to 72 characters"
            required
          />
          <Input
            label="Display Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Select
            label="Role"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            options={[
              { value: 'user', label: 'Operator (user)' },
              { value: 'admin', label: 'Administrator (admin)' },
            ]}
          />
          {createErr && <ErrorBanner title="Create failed" message={createErr} />}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isCreatingUser}>
              Create Account
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmUserDelete)}
        onClose={() => setConfirmUserDelete(null)}
        onConfirm={handleDeleteUser}
        title={`Delete user ${confirmUserDelete?.email}?`}
        description="Permanently deletes this user, their sessions, and their owned servers."
        confirmLabel="Delete User"
        isLoading={isDeletingUser}
      />

      <ConfirmDialog
        open={Boolean(confirmServerDelete)}
        onClose={() => setConfirmServerDelete(null)}
        onConfirm={handleDeleteServer}
        title={`Delete server ${confirmServerDelete?.name}?`}
        description="Permanently removes this server and its stored metrics, logs, and incidents."
        confirmLabel="Delete Server"
        isLoading={isDeletingServer}
      />

      <ConfirmDialog
        open={confirmRetention}
        onClose={() => setConfirmRetention(false)}
        onConfirm={handleRetention}
        title="Run database retention cleanup?"
        description="Deletes expired sessions and telemetry/logs/incidents older than the backend's configured retention periods."
        confirmLabel="Run Retention Sweep"
        confirmVariant="primary"
        isLoading={isPruning}
      />
    </div>
  );
}
