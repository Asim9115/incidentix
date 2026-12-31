import {
  Check,
  Copy,
  Eye,
  KeyRound,
  Plus,
  Server,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  useDeleteServerMutation,
  useGetLogsQuery,
  useGetMetricsQuery,
  useGetServersQuery,
  useRegisterServerMutation,
  useRotateServerTokenMutation,
  useUpdateServerConfigMutation,
} from '../store/api/incidentixApi';
import { pushToast } from '../store/slices/toastSlice';
import {
  EMPTY_ARRAY,
  formatApiError,
  formatBytes,
  formatRelativeTime,
  formatTime,
} from '../utils/formatters';
import {
  Button,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorBanner,
  Input,
  MetricBar,
  Select,
  StatusBadge,
  Table,
  TableContainer,
  TableHead,
  TableSkeleton,
  Tooltip,
} from '../components/ui';

const PRESET_DEFAULTS = {
  standard: {
    scrape_interval_sec: 15,
    cpu_max: 85,
    memory_max: 85,
    disk_max: 90,
    log_window_sec: 60,
    log_4xx_max: 25,
    log_5xx_max: 10,
  },
  strict: {
    scrape_interval_sec: 10,
    cpu_max: 70,
    memory_max: 75,
    disk_max: 80,
    log_window_sec: 60,
    log_4xx_max: 10,
    log_5xx_max: 3,
  },
  relaxed: {
    scrape_interval_sec: 30,
    cpu_max: 95,
    memory_max: 95,
    disk_max: 95,
    log_window_sec: 120,
    log_4xx_max: 50,
    log_5xx_max: 25,
  },
};

export function ServersPage({ onNavigate }) {
  const dispatch = useDispatch();
  const serversQ = useGetServersQuery(undefined, { pollingInterval: 10000 });
  const metricsQ = useGetMetricsQuery({ limit: 300 }, { pollingInterval: 10000 });
  const logsQ = useGetLogsQuery({ limit: 100 }, { pollingInterval: 15000 });

  const [registerServer, { isLoading: isRegistering }] = useRegisterServerMutation();
  const [updateConfig, { isLoading: isUpdatingConfig }] = useUpdateServerConfigMutation();
  const [rotateToken, { isLoading: isRotating }] = useRotateServerTokenMutation();
  const [deleteServer, { isLoading: isDeleting }] = useDeleteServerMutation();

  const [registerOpen, setRegisterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [newName, setNewName] = useState('');
  const [newPreset, setNewPreset] = useState('standard');
  const [newWebhook, setNewWebhook] = useState('');
  const [registerError, setRegisterError] = useState('');

  const [issuedTokenInfo, setIssuedTokenInfo] = useState(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const [editingServer, setEditingServer] = useState(null);
  const [configForm, setConfigForm] = useState(PRESET_DEFAULTS.standard);
  const [configPreset, setConfigPreset] = useState('standard');
  const [configWebhook, setConfigWebhook] = useState('');
  const [configError, setConfigError] = useState('');

  const [confirmRotate, setConfirmRotate] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const servers = serversQ.data ?? EMPTY_ARRAY;
  const metrics = metricsQ.data ?? EMPTY_ARRAY;
  const logs = logsQ.data ?? EMPTY_ARRAY;

  const latestMetricByServer = useMemo(() => {
    const map = {};
    for (const m of metrics) {
      if (!map[m.server_id]) map[m.server_id] = m;
    }
    return map;
  }, [metrics]);

  // Derive hostnames from ingested logs if present (servers table itself does not store hostname)
  const hostnameByServer = useMemo(() => {
    const map = {};
    for (const entry of logs) {
      if (!map[entry.server_id] && entry?.data?.hostname) {
        map[entry.server_id] = entry.data.hostname;
      }
    }
    return map;
  }, [logs]);

  const visibleServers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return servers.filter((server) => {
      const statusMatches = statusFilter === 'all' || (statusFilter === 'online' ? server.online : !server.online);
      const searchMatches = !query || [server.name, server.id, hostnameByServer[server.id]]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      return statusMatches && searchMatches;
    });
  }, [servers, hostnameByServer, searchQuery, statusFilter]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setRegisterError('');
    if (!newName.trim()) {
      setRegisterError('Server name is required.');
      return;
    }
    try {
      const res = await registerServer({
        name: newName.trim(),
        preset: newPreset,
        discord_webhook_url: newWebhook.trim() || undefined,
      }).unwrap();
      setRegisterOpen(false);
      setNewName('');
      setNewWebhook('');
      setIssuedTokenInfo({
        name: res.name,
        serverId: res.server_id,
        token: res.token,
        title: 'Agent Token Issued',
      });
      dispatch(pushToast({ type: 'success', title: `Registered ${res.name}` }));
    } catch (err) {
      setRegisterError(formatApiError(err, 'Failed to register server.'));
    }
  };

  const openEditConfig = (srv) => {
    setEditingServer(srv);
    setConfigPreset(srv.preset || 'standard');
    setConfigForm({
      scrape_interval_sec: srv.scrape_interval_sec || 15,
      cpu_max: srv.cpu_max || 85,
      memory_max: srv.memory_max || 85,
      disk_max: srv.disk_max || 90,
      log_window_sec: srv.log_window_sec || 60,
      log_4xx_max: srv.log_4xx_max || 25,
      log_5xx_max: srv.log_5xx_max || 10,
    });
    setConfigWebhook(srv.discord_webhook_url || '');
    setConfigError('');
  };

  const handlePresetChange = (preset) => {
    setConfigPreset(preset);
    if (PRESET_DEFAULTS[preset]) {
      setConfigForm(PRESET_DEFAULTS[preset]);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!editingServer) return;
    setConfigError('');
    try {
      await updateConfig({
        serverId: editingServer.id,
        preset: configPreset,
        scrape_interval_sec: Number(configForm.scrape_interval_sec),
        cpu_max: Number(configForm.cpu_max),
        memory_max: Number(configForm.memory_max),
        disk_max: Number(configForm.disk_max),
        log_window_sec: Number(configForm.log_window_sec),
        log_4xx_max: Number(configForm.log_4xx_max),
        log_5xx_max: Number(configForm.log_5xx_max),
        discord_webhook_url: configWebhook.trim(),
      }).unwrap();
      setEditingServer(null);
      dispatch(
        pushToast({
          type: 'success',
          title: 'Configuration updated',
          description: 'Agent will sync the new config_version on its next poll.',
        })
      );
    } catch (err) {
      setConfigError(formatApiError(err, 'Failed to update server configuration.'));
    }
  };

  const handleRotateConfirm = async () => {
    if (!confirmRotate) return;
    try {
      const res = await rotateToken(confirmRotate.id).unwrap();
      const srvName = confirmRotate.name;
      setConfirmRotate(null);
      setIssuedTokenInfo({
        name: srvName,
        serverId: res.server_id,
        token: res.token,
        title: 'Agent Token Rotated',
      });
      dispatch(pushToast({ type: 'success', title: `Token rotated for ${srvName}` }));
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Token rotation failed',
          description: formatApiError(err),
        })
      );
    }
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return;
    try {
      await deleteServer(confirmDelete.id).unwrap();
      dispatch(
        pushToast({
          type: 'success',
          title: `Deleted server ${confirmDelete.name}`,
        })
      );
      setConfirmDelete(null);
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Failed to delete server',
          description: formatApiError(err),
        })
      );
    }
  };

  const handleCopyToken = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      dispatch(
        pushToast({
          type: 'warning',
          title: 'Clipboard blocked',
          description: 'Copy the token manually from the field.',
        })
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header action strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-400">
            Registered hosts, current heartbeat state, and reported resource samples.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setRegisterOpen(true)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Register Server
        </Button>
      </div>

      {!serversQ.isLoading && !serversQ.isError && servers.length > 0 && (
        <div className="flex flex-col gap-3 border-y border-zinc-800 py-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid flex-1 gap-3 sm:max-w-2xl sm:grid-cols-[minmax(0,1fr)_10rem]">
            <Input
              label="Find a server"
              placeholder="Name, hostname, or ID"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            <Select
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'online', label: 'Online' },
                { value: 'offline', label: 'Offline' },
              ]}
            />
          </div>
          <p className="text-xs text-zinc-500 tabular-nums">
            {visibleServers.length} of {servers.length} returned
          </p>
        </div>
      )}

      {/* Inventory */}
      {serversQ.isLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : serversQ.isError ? (
        <ErrorBanner
          title="Could not load servers"
          message={formatApiError(serversQ.error)}
          onRetry={serversQ.refetch}
        />
      ) : servers.length === 0 ? (
        <EmptyState
          icon={Server}
          title="No Linux servers registered"
          description="Register your first server to mint an ixa- agent bearer token and deploy monitoring."
          action={
            <Button variant="primary" size="sm" onClick={() => setRegisterOpen(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Register Server
            </Button>
          }
        />
      ) : visibleServers.length === 0 ? (
        <EmptyState
          icon={Server}
          title="No matching servers"
          description="Change the search or status filter to see other servers."
          action={
            <Button variant="secondary" size="sm" onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <TableContainer>
          <Table>
            <TableHead>
              <tr>
                <th scope="col" className="px-3.5 py-2.5">Server / Hostname</th>
                <th scope="col" className="px-3.5 py-2.5">Status</th>
                <th scope="col" className="px-3.5 py-2.5">Last Heartbeat</th>
                <th scope="col" className="px-3.5 py-2.5 min-w-[210px]">Utilization</th>
                <th scope="col" className="px-3.5 py-2.5">Hardware & Preset</th>
                <th scope="col" className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </TableHead>
            <tbody className="divide-y divide-zinc-800/70">
              {visibleServers.map((srv) => {
                const latest = latestMetricByServer[srv.id];
                const derivedHost = hostnameByServer[srv.id];
                return (
                  <tr key={srv.id} className="hover:bg-zinc-900/40 align-top">
                    <td className="px-3.5 py-3">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/servers/${srv.id}`)}
                        className="text-left font-medium text-zinc-100 hover:underline cursor-pointer"
                      >
                        {srv.name}
                      </button>
                      <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        {derivedHost ? `host: ${derivedHost}` : 'hostname: —'}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-zinc-600">
                        {srv.id}
                      </div>
                    </td>

                    <td className="px-3.5 py-3">
                      <StatusBadge value={srv.online ? 'online' : 'offline'} />
                    </td>

                    <td className="px-3.5 py-3 tabular-nums">
                      <Tooltip content={formatTime(srv.last_seen_at)}>
                        <span className="text-zinc-300">
                          {formatRelativeTime(srv.last_seen_at)}
                        </span>
                      </Tooltip>
                    </td>

                    <td className="px-3.5 py-3 space-y-1.5">
                      {latest ? (
                        <>
                          <MetricBar
                            label="CPU"
                            value={latest.cpu}
                            threshold={srv.cpu_max}
                          />
                          <MetricBar
                            label="RAM"
                            value={latest.ram}
                            threshold={srv.memory_max}
                          />
                          <MetricBar
                            label="Disk"
                            value={latest.space}
                            threshold={srv.disk_max}
                          />
                        </>
                      ) : (
                        <span className="text-[11px] text-zinc-500">
                          {metricsQ.isLoading
                            ? 'Loading latest samples'
                            : metricsQ.isError
                              ? 'Metric query unavailable'
                              : 'No sample in latest query'}
                        </span>
                      )}
                    </td>

                    <td className="px-3.5 py-3 text-[11px] text-zinc-400 tabular-nums space-y-0.5">
                      <div>
                        RAM {formatBytes(srv.total_ram)} · Disk{' '}
                        {formatBytes(srv.total_space)}
                      </div>
                      <div className="font-mono text-zinc-500">
                        {srv.preset || 'standard'} (v{srv.config_version || 1}) ·{' '}
                        {srv.scrape_interval_sec}s
                      </div>
                    </td>

                    <td className="px-3.5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip content="View server details & metrics">
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Inspect ${srv.name}`}
                            onClick={() => onNavigate(`/servers/${srv.id}`)}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Configure thresholds">
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Configure ${srv.name}`}
                            onClick={() => openEditConfig(srv)}
                          >
                            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Rotate agent token">
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Rotate token for ${srv.name}`}
                            onClick={() => setConfirmRotate(srv)}
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Delete server">
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Delete ${srv.name}`}
                            onClick={() => setConfirmDelete(srv)}
                            className="text-red-400 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </Tooltip>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableContainer>
      )}

      {/* Register Server Dialog */}
      <Dialog
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register Linux Server"
        description="Generates an ixa- agent bearer token and initial alert preset."
      >
        <form onSubmit={handleRegister} className="space-y-4">
          <Input
            label="Server Name"
            placeholder="prod-api-01"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
            required
          />
          <Select
            label="Threshold Preset"
            value={newPreset}
            onChange={(e) => setNewPreset(e.target.value)}
            options={[
              { value: 'standard', label: 'Standard (CPU 85% / RAM 85% / Disk 90%)' },
              { value: 'strict', label: 'Strict (CPU 70% / RAM 75% / Disk 80%)' },
              { value: 'relaxed', label: 'Relaxed (CPU 95% / RAM 95% / Disk 95%)' },
            ]}
          />
          <Input
            label="Server Discord Webhook URL (optional)"
            placeholder="https://discord.com/api/webhooks/..."
            value={newWebhook}
            onChange={(e) => setNewWebhook(e.target.value)}
            hint="Overrides your account webhook specifically for this server."
          />
          {registerError && (
            <ErrorBanner title="Registration error" message={registerError} />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isRegistering}>
              Mint Server Token
            </Button>
          </div>
        </form>
      </Dialog>

      {/* One-time Token Display Dialog */}
      <Dialog
        open={Boolean(issuedTokenInfo)}
        onClose={() => {
          setIssuedTokenInfo(null);
          setCopiedToken(false);
        }}
        title={issuedTokenInfo?.title || 'Agent Token'}
        description={`Store this credential securely for ${issuedTokenInfo?.name}. The backend stores only a SHA-256 hash and will not show this plaintext token again.`}
        maxWidth="max-w-lg"
        footer={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setIssuedTokenInfo(null);
              setCopiedToken(false);
            }}
          >
            Done
          </Button>
        }
      >
        {issuedTokenInfo && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-700 bg-[#09090b] p-3">
              <code className="break-all font-mono text-xs text-emerald-300">
                {issuedTokenInfo.token}
              </code>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => handleCopyToken(issuedTokenInfo.token)}
              >
                {copiedToken ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy
                  </>
                )}
              </Button>
            </div>
            <div className="space-y-2 rounded-md border border-zinc-800 bg-[#09090b] p-3 text-[11px] text-zinc-400">
              <p className="font-medium text-zinc-200">Install the agent on the Linux server</p>
              <ol className="list-inside list-decimal space-y-1.5">
                <li>Open the <a href="https://github.com/asim9115/incidentix/releases" target="_blank" rel="noreferrer" className="text-blue-300 underline decoration-blue-300/40 underline-offset-2 hover:text-blue-200">Incidentix GitHub Releases page</a> and copy a published version tag.</li>
                <li>Run these commands on the monitored host. Replace <code className="font-mono text-zinc-300">vX.Y.Z</code> with that tag:</li>
              </ol>
              <pre className="overflow-x-auto rounded border border-zinc-800 bg-[#070708] p-2.5 font-mono text-[11px] text-zinc-300">
{`curl -fLO https://github.com/asim9115/incidentix/releases/download/vX.Y.Z/install-agent.sh
sudo bash install-agent.sh --version vX.Y.Z`}
              </pre>
              <p>The installer downloads the matching Linux binary, verifies its checksum, and prompts for your API URL and agent token. It does not need Git or Go on the monitored host.</p>
              <p>After setup, check <code className="font-mono text-zinc-300">sudo systemctl status incidentix-agent</code>. Keep this token private; it is shown only once.</p>
            </div>
          </div>
        )}
      </Dialog>

      {/* Edit Threshold Config Dialog */}
      <Dialog
        open={Boolean(editingServer)}
        onClose={() => setEditingServer(null)}
        title={`Configure ${editingServer?.name || 'Server'}`}
        description="Updates server config_version; agents pull changes on their next heartbeat."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <Select
            label="Preset"
            value={configPreset}
            onChange={(e) => handlePresetChange(e.target.value)}
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'strict', label: 'Strict' },
              { value: 'relaxed', label: 'Relaxed' },
              { value: 'custom', label: 'Custom' },
            ]}
          />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Input
              label="Scrape Interval (s)"
              type="number"
              min={5}
              max={3600}
              value={configForm.scrape_interval_sec}
              onChange={(e) => {
                setConfigPreset('custom');
                setConfigForm((prev) => ({
                  ...prev,
                  scrape_interval_sec: e.target.value,
                }));
              }}
            />
            <Input
              label="CPU Max (%)"
              type="number"
              min={1}
              max={100}
              value={configForm.cpu_max}
              onChange={(e) => {
                setConfigPreset('custom');
                setConfigForm((prev) => ({ ...prev, cpu_max: e.target.value }));
              }}
            />
            <Input
              label="RAM Max (%)"
              type="number"
              min={1}
              max={100}
              value={configForm.memory_max}
              onChange={(e) => {
                setConfigPreset('custom');
                setConfigForm((prev) => ({ ...prev, memory_max: e.target.value }));
              }}
            />
            <Input
              label="Disk Max (%)"
              type="number"
              min={1}
              max={100}
              value={configForm.disk_max}
              onChange={(e) => {
                setConfigPreset('custom');
                setConfigForm((prev) => ({ ...prev, disk_max: e.target.value }));
              }}
            />
            <Input
              label="Log Window (s)"
              type="number"
              min={10}
              max={3600}
              value={configForm.log_window_sec}
              onChange={(e) => {
                setConfigPreset('custom');
                setConfigForm((prev) => ({
                  ...prev,
                  log_window_sec: e.target.value,
                }));
              }}
            />
            <Input
              label="5xx Burst Max"
              type="number"
              min={1}
              value={configForm.log_5xx_max}
              onChange={(e) => {
                setConfigPreset('custom');
                setConfigForm((prev) => ({ ...prev, log_5xx_max: e.target.value }));
              }}
            />
          </div>

          <Input
            label="Discord Webhook Override"
            placeholder="https://discord.com/api/webhooks/..."
            value={configWebhook}
            onChange={(e) => setConfigWebhook(e.target.value)}
            hint="Leave empty to fall back to your user profile webhook."
          />

          {configError && (
            <ErrorBanner title="Configuration error" message={configError} />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setEditingServer(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isUpdatingConfig}>
              Save Config
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Rotate Token Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmRotate)}
        onClose={() => setConfirmRotate(null)}
        onConfirm={handleRotateConfirm}
        title={`Rotate token for ${confirmRotate?.name || 'server'}?`}
        description="Immediately invalidates the current ixa- agent token. Any running agent on this host will stop reporting until updated with the new token."
        confirmLabel="Rotate Token"
        confirmVariant="primary"
        isLoading={isRotating}
      />

      {/* Delete Server Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={`Delete ${confirmDelete?.name || 'server'}?`}
        description="Permanently removes this server and its telemetry, logs, and incidents from Incidentix. This action cannot be undone."
        confirmLabel="Delete Server"
        confirmVariant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}
