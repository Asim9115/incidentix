import { ArrowLeft, KeyRound, Server, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  useDeleteServerMutation,
  useGetIncidentsQuery,
  useGetLogsQuery,
  useGetMetricsQuery,
  useGetServersQuery,
  useResolveIncidentMutation,
  useRotateServerTokenMutation,
} from '../store/api/incidentixApi';
import { pushToast } from '../store/slices/toastSlice';
import {
  EMPTY_ARRAY,
  extractLogHostname,
  formatApiError,
  formatBytes,
  formatRelativeTime,
  formatTime,
  getRangeBounds,
} from '../utils/formatters';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartSkeleton,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorBanner,
  StatusBadge,
  Table,
  TableContainer,
  TableHead,
  TableSkeleton,
  TelemetryChart,
} from '../components/ui';

const TIME_RANGES = ['15m', '1h', '6h', '24h', '7d'];

export function ServerDetailPage({ serverId, onNavigate }) {
  const dispatch = useDispatch();
  const [rangeKey, setRangeKey] = useState('6h');
  const [rangeAnchor, setRangeAnchor] = useState(() => Date.now());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [rotatedToken, setRotatedToken] = useState('');

  const serversQ = useGetServersQuery(undefined, { pollingInterval: 10000 });
  const bounds = useMemo(() => {
    void rangeAnchor;
    return getRangeBounds(rangeKey);
  }, [rangeKey, rangeAnchor]);

  const metricsQ = useGetMetricsQuery(
    { serverId, from: bounds.from, to: bounds.to, limit: 300 },
    { skip: !serverId, pollingInterval: 10000 }
  );
  const logsQ = useGetLogsQuery(
    { serverId, limit: 30 },
    { skip: !serverId, pollingInterval: 15000 }
  );
  const incidentsQ = useGetIncidentsQuery(
    { serverId, limit: 50 },
    { skip: !serverId, pollingInterval: 15000 }
  );

  const [rotateToken, { isLoading: isRotating }] = useRotateServerTokenMutation();
  const [deleteServer, { isLoading: isDeleting }] = useDeleteServerMutation();
  const [resolveIncident, { isLoading: isResolving }] = useResolveIncidentMutation();

  const servers = serversQ.data ?? EMPTY_ARRAY;
  const server = servers.find((s) => s.id === serverId) || null;
  const metrics = metricsQ.data ?? EMPTY_ARRAY;
  const logs = logsQ.data ?? EMPTY_ARRAY;
  const incidents = incidentsQ.data ?? EMPTY_ARRAY;

  const derivedHostname = useMemo(() => extractLogHostname(logs), [logs]);

  if (serversQ.isLoading) {
    return (
      <div className="space-y-4">
        <TableSkeleton rows={3} cols={4} />
        <ChartSkeleton />
      </div>
    );
  }

  if (serversQ.isError) {
    return (
      <ErrorBanner
        title="Failed to load server metadata"
        message={formatApiError(serversQ.error)}
        onRetry={serversQ.refetch}
      />
    );
  }

  if (!server) {
    return (
      <EmptyState
        icon={Server}
        title="Server not found"
        description={`No registered server matches ID "${serverId}" in your account.`}
        action={
          <Button variant="secondary" size="sm" onClick={() => onNavigate('/servers')}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Servers
          </Button>
        }
      />
    );
  }

  const handleRotate = async () => {
    try {
      const res = await rotateToken(server.id).unwrap();
      setConfirmRotate(false);
      setRotatedToken(res.token);
      dispatch(pushToast({ type: 'success', title: `Rotated token for ${server.name}` }));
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

  const handleDelete = async () => {
    try {
      await deleteServer(server.id).unwrap();
      dispatch(pushToast({ type: 'success', title: `Deleted ${server.name}` }));
      onNavigate('/servers', { replace: true });
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Delete failed',
          description: formatApiError(err),
        })
      );
    }
  };

  const handleResolve = async (incidentId) => {
    try {
      await resolveIncident(incidentId).unwrap();
      dispatch(pushToast({ type: 'success', title: 'Incident resolved' }));
    } catch (err) {
      dispatch(
        pushToast({
          type: 'error',
          title: 'Could not resolve incident',
          description: formatApiError(err),
        })
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onNavigate('/servers')}
            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Servers</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold text-zinc-100">{server.name}</h2>
            <StatusBadge value={server.online ? 'online' : 'offline'} />
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
              {server.preset || 'standard'} · v{server.config_version || 1}
            </span>
          </div>
          <p className="font-mono text-[11px] text-zinc-500">
            ID: {server.id}
            {derivedHostname ? ` · Hostname (from logs): ${derivedHostname}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmRotate(true)}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            Rotate Token
          </Button>
          <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      {/* Metadata Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Host Liveness</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-500">Last Heartbeat</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {formatRelativeTime(server.last_seen_at)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Heartbeat UTC/Local</span>
              <span className="font-mono text-zinc-400 tabular-nums">
                {formatTime(server.last_seen_at)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Hostname</span>
              <span className="font-mono text-zinc-300">
                {derivedHostname || '—'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Hardware Specs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-500">Total RAM</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {formatBytes(server.total_ram)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Total Disk Space</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {formatBytes(server.total_space)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Reported vCPUs</span>
              <span className="font-mono text-zinc-400 tabular-nums">
                {server.total_cpu > 0 ? server.total_cpu : 'Not reported'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Synced Thresholds</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-zinc-500 font-sans">CPU / RAM / Disk</span>
              <span className="text-zinc-200">
                {server.cpu_max}% / {server.memory_max}% / {server.disk_max}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500 font-sans">Scrape Interval</span>
              <span className="text-zinc-200">{server.scrape_interval_sec}s</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500 font-sans">HTTP 4xx / 5xx Window</span>
              <span className="text-zinc-200">
                {server.log_4xx_max} / {server.log_5xx_max} in {server.log_window_sec}s
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Time Range + Charts */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Historical Telemetry
        </h3>
        <div
          role="group"
          aria-label="Server time range"
          className="inline-flex rounded-md border border-zinc-800 bg-[#0d0d0f] p-0.5"
        >
          {TIME_RANGES.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setRangeKey(key);
                setRangeAnchor(Date.now());
              }}
              aria-pressed={rangeKey === key}
              className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                rangeKey === key
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {metricsQ.isLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartSkeleton />
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      ) : metricsQ.isError ? (
        <ErrorBanner
          title="Could not load server metrics"
          message={formatApiError(metricsQ.error)}
          onRetry={metricsQ.refetch}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <TelemetryChart
            title="CPU (%)"
            samples={metrics}
            valueKey="cpu"
            threshold={server.cpu_max}
            color="#f4f4f5"
            fillColor="rgba(244, 244, 245, 0.08)"
          />
          <TelemetryChart
            title="Memory (%)"
            samples={metrics}
            valueKey="ram"
            threshold={server.memory_max}
            color="#38bdf8"
            fillColor="rgba(56, 189, 248, 0.08)"
          />
          <TelemetryChart
            title="Disk (%)"
            samples={metrics}
            valueKey="space"
            threshold={server.disk_max}
            color="#fbbf24"
            fillColor="rgba(251, 191, 36, 0.08)"
          />
        </div>
      )}

      {/* Server Incidents & Logs */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Incidents on {server.name}</CardTitle>
            <CardDescription>Click any incident to open snapshot & processes</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {incidentsQ.isLoading ? (
              <div className="p-4">
                <TableSkeleton rows={4} cols={4} />
              </div>
            ) : incidentsQ.isError ? (
              <div className="p-4">
                <ErrorBanner
                  title="Failed to load server incidents"
                  message={formatApiError(incidentsQ.error)}
                  onRetry={incidentsQ.refetch}
                />
              </div>
            ) : incidents.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No incidents recorded for this host"
                  description="Threshold violations or log bursts detected for this host will appear here."
                />
              </div>
            ) : (
              <TableContainer className="border-0 rounded-none">
                <Table>
                  <TableHead>
                    <tr>
                      <th scope="col" className="px-3.5 py-2">Type</th>
                      <th scope="col" className="px-3.5 py-2">Severity</th>
                      <th scope="col" className="px-3.5 py-2">Status</th>
                      <th scope="col" className="px-3.5 py-2 text-right">Action</th>
                    </tr>
                  </TableHead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {incidents.map((inc) => (
                      <tr key={inc.id} className="hover:bg-zinc-900/40">
                        <td className="px-3.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/incidents/${inc.id}`)}
                            className="font-mono text-xs text-zinc-100 hover:underline cursor-pointer"
                          >
                            {inc.type}
                          </button>
                          <div className="text-[11px] text-zinc-500">
                            {formatTime(inc.detected_at || inc.timestamp)}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge value={inc.severity} />
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge value={inc.status} />
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {inc.status !== 'solved' ? (
                            <Button
                              variant="secondary"
                              size="xs"
                              disabled={isResolving}
                              onClick={() => handleResolve(inc.id)}
                            >
                              Resolve
                            </Button>
                          ) : (
                            <span className="text-[11px] text-zinc-500">Done</span>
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

        <Card>
          <CardHeader>
            <CardTitle>Recent Logs on {server.name}</CardTitle>
            <CardDescription>Latest 30 entries collected from this node</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {logsQ.isLoading ? (
              <div className="p-4">
                <TableSkeleton rows={4} cols={3} />
              </div>
            ) : logsQ.isError ? (
              <div className="p-4">
                <ErrorBanner
                  title="Failed to load server logs"
                  message={formatApiError(logsQ.error)}
                  onRetry={logsQ.refetch}
                />
              </div>
            ) : logs.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No logs collected yet"
                  description="Verify journald or HTTP log paths on the host agent."
                />
              </div>
            ) : (
              <ul className="divide-y divide-zinc-800/70 max-h-[380px] overflow-y-auto">
                {logs.map((entry) => (
                  <li key={entry.id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <StatusBadge value={entry.severity || 'info'} />
                        <span className="truncate font-mono text-zinc-300">
                          {entry.service || entry.source || 'system'}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-zinc-500">
                        {formatTime(entry.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-[11px] text-zinc-400">
                      {entry.message || '—'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={confirmRotate}
        onClose={() => setConfirmRotate(false)}
        onConfirm={handleRotate}
        title={`Rotate token for ${server.name}?`}
        description="The existing agent bearer token will stop working immediately."
        confirmLabel="Rotate Token"
        confirmVariant="primary"
        isLoading={isRotating}
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title={`Delete ${server.name}?`}
        description="All telemetry, logs, and incidents associated with this server will be permanently deleted."
        confirmLabel="Delete Server"
        confirmVariant="danger"
        isLoading={isDeleting}
      />
      <Dialog
        open={Boolean(rotatedToken)}
        onClose={() => setRotatedToken('')}
        title="New Agent Token"
        description="Copy this token now; it will not be shown again."
        footer={
          <Button variant="primary" size="sm" onClick={() => setRotatedToken('')}>
            Close
          </Button>
        }
      >
        <code className="block break-all rounded border border-zinc-800 bg-[#09090b] p-3 font-mono text-xs text-emerald-300">
          {rotatedToken}
        </code>
      </Dialog>
    </div>
  );
}
