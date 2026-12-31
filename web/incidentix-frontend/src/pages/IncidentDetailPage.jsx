import { AlertOctagon, ArrowLeft, CheckCircle2, Cpu, FileText, Terminal } from 'lucide-react';
import { useMemo } from 'react';
import { useDispatch } from 'react-redux';
import {
  useGetIncidentByIdQuery,
  useGetLogsQuery,
  useGetServersQuery,
  useResolveIncidentMutation,
} from '../store/api/incidentixApi';
import { pushToast } from '../store/slices/toastSlice';
import {
  EMPTY_ARRAY,
  formatApiError,
  formatDurationBetween,
  formatPercent,
  formatTime,
} from '../utils/formatters';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  MetricBar,
  StatusBadge,
  Table,
  TableContainer,
  TableHead,
  TableSkeleton,
} from '../components/ui';

function extractSnapshotData(data) {
  if (!data || typeof data !== 'object') {
    return { metrics: null, processes: [], logs: [], message: '' };
  }
  const metrics =
    data.metrics && typeof data.metrics === 'object'
      ? data.metrics
      : typeof data.cpu === 'number' || typeof data.ram === 'number'
        ? { cpu: data.cpu, ram: data.ram, space: data.space ?? data.disk }
        : null;

  const processes = Array.isArray(data.processes)
    ? data.processes
    : Array.isArray(data.top_processes)
      ? data.top_processes
      : [];

  const logs = Array.isArray(data.logs)
    ? data.logs
    : Array.isArray(data.recent_logs)
      ? data.recent_logs
      : [];

  const message =
    typeof data.message === 'string'
      ? data.message
      : typeof data.reason === 'string'
        ? data.reason
        : typeof data.summary === 'string'
          ? data.summary
          : '';

  return { metrics, processes, logs, message };
}

export function IncidentDetailPage({ incidentId, onNavigate }) {
  const dispatch = useDispatch();
  const incidentQ = useGetIncidentByIdQuery(incidentId, { skip: !incidentId });
  const serversQ = useGetServersQuery();
  const [resolveIncident, { isLoading: isResolving }] = useResolveIncidentMutation();

  const incident = incidentQ.data;
  const servers = serversQ.data ?? EMPTY_ARRAY;

  const server = useMemo(
    () => servers.find((s) => s.id === incident?.server_id) || null,
    [servers, incident]
  );

  // Also query surrounding server logs around/prior to incident timestamp for additional investigation context
  const surroundingLogsQ = useGetLogsQuery(
    {
      serverId: incident?.server_id,
      before: incident?.last_seen_at || incident?.detected_at || incident?.timestamp,
      limit: 20,
    },
    { skip: !incident?.server_id }
  );

  const snapshot = useMemo(
    () => extractSnapshotData(incident?.data),
    [incident?.data]
  );

  const handleResolve = async () => {
    if (!incident) return;
    try {
      await resolveIncident(incident.id).unwrap();
      dispatch(pushToast({ type: 'success', title: 'Incident marked as resolved' }));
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

  if (incidentQ.isLoading) {
    return (
      <div className="space-y-4">
        <TableSkeleton rows={4} cols={4} />
        <TableSkeleton rows={5} cols={4} />
      </div>
    );
  }

  if (incidentQ.isError) {
    if (incidentQ.error?.status === 404) {
      return (
        <EmptyState
          icon={AlertOctagon}
          title="Incident not found"
          description={`No incident record with ID "${incidentId}" exists or belongs to your account.`}
          action={
            <Button variant="secondary" size="sm" onClick={() => onNavigate('/incidents')}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Incidents
            </Button>
          }
        />
      );
    }
    return (
      <ErrorBanner
        title="Failed to load incident details"
        message={formatApiError(incidentQ.error)}
        onRetry={incidentQ.refetch}
      />
    );
  }

  if (!incident) return null;

  const isSolved = incident.status === 'solved';
  const contextLogs =
    snapshot.logs.length > 0 ? snapshot.logs : surroundingLogsQ.data || [];
  const snapshotHasMetrics = [
    snapshot.metrics?.cpu,
    snapshot.metrics?.ram ?? snapshot.metrics?.memory,
    snapshot.metrics?.space ?? snapshot.metrics?.disk,
  ].some((value) => typeof value === 'number' && Number.isFinite(value));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onNavigate('/incidents')}
            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Incidents</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-mono text-lg font-semibold text-zinc-100">
              {incident.type}
            </h2>
            <StatusBadge value={incident.severity} />
            <StatusBadge value={incident.status} />
          </div>
          <p className="font-mono text-[11px] text-zinc-500">
            ID: {incident.id}
            {incident.fingerprint ? ` · Fingerprint: ${incident.fingerprint}` : ''}
          </p>
        </div>

        {!isSolved && (
          <Button
            variant="primary"
            size="sm"
            isLoading={isResolving}
            onClick={handleResolve}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Mark Resolved
          </Button>
        )}
      </div>

      {/* Metadata & Metric Snapshot */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Timeline & Host</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Affected Server</span>
              <button
                type="button"
                onClick={() => onNavigate(`/servers/${incident.server_id}`)}
                className="font-medium text-zinc-100 hover:underline cursor-pointer"
              >
                {server?.name || incident.server_id}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Detected At</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {formatTime(incident.detected_at || incident.timestamp)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Last Seen At</span>
              <span className="font-mono text-zinc-300 tabular-nums">
                {formatTime(incident.last_seen_at)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Resolved At</span>
              <span className="font-mono text-zinc-300 tabular-nums">
                {incident.resolved_at ? formatTime(incident.resolved_at) : 'Unresolved'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Duration</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {formatDurationBetween(
                  incident.detected_at || incident.timestamp,
                  incident.resolved_at
                )}
              </span>
            </div>
            {snapshot.message && (
              <div className="mt-2 rounded border border-zinc-800 bg-[#09090b] p-2.5 text-zinc-300">
                {snapshot.message}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Captured Metric Snapshot</CardTitle>
            <CardDescription>
              Host utilization captured in incident payload at trigger time
            </CardDescription>
          </CardHeader>
          <CardContent>
            {snapshotHasMetrics ? (
              <div className="space-y-3">
                {typeof snapshot.metrics.cpu === 'number' && (
                  <MetricBar
                    label="CPU Utilization"
                    value={snapshot.metrics.cpu}
                    threshold={server?.cpu_max}
                  />
                )}
                {typeof (snapshot.metrics.ram ?? snapshot.metrics.memory) === 'number' && (
                  <MetricBar
                    label="Memory Utilization"
                    value={snapshot.metrics.ram ?? snapshot.metrics.memory}
                    threshold={server?.memory_max}
                  />
                )}
                {typeof (snapshot.metrics.space ?? snapshot.metrics.disk) === 'number' && (
                  <MetricBar
                    label="Disk Utilization"
                    value={snapshot.metrics.space ?? snapshot.metrics.disk}
                    threshold={server?.disk_max}
                  />
                )}
              </div>
            ) : (
              <EmptyState
                icon={Cpu}
                title="No metric snapshot in incident payload"
                description="This incident type did not attach a CPU/RAM/disk metrics object."
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Processes Snapshot */}
      <Card>
        <CardHeader>
          <CardTitle>Process Snapshot ({snapshot.processes.length})</CardTitle>
          <CardDescription>
            Processes reported in incident.data.processes when the alert fired
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {snapshot.processes.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={Terminal}
                title="No process snapshot attached"
                description="The agent did not attach process table entries for this incident record."
              />
            </div>
          ) : (
            <TableContainer className="border-0 rounded-none">
              <Table>
                <TableHead>
                  <tr>
                    <th scope="col" className="px-3.5 py-2">PID</th>
                    <th scope="col" className="px-3.5 py-2">Command / Name</th>
                    <th scope="col" className="px-3.5 py-2 text-right">CPU</th>
                    <th scope="col" className="px-3.5 py-2 text-right">Memory</th>
                  </tr>
                </TableHead>
                <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                  {snapshot.processes.map((proc, idx) => (
                    <tr key={`${proc.pid || idx}`} className="hover:bg-zinc-900/40">
                      <td className="px-3.5 py-2 font-mono text-zinc-400">
                        {proc.pid ?? '—'}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-zinc-200">
                        {proc.name || proc.command || proc.cmd || '—'}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono text-zinc-200">
                        {typeof proc.cpu === 'number'
                          ? formatPercent(proc.cpu)
                          : typeof proc.cpu_percent === 'number'
                            ? formatPercent(proc.cpu_percent)
                            : '—'}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono text-zinc-200">
                        {typeof proc.mem === 'number'
                          ? formatPercent(proc.mem)
                          : typeof proc.memory_percent === 'number'
                            ? formatPercent(proc.memory_percent)
                            : typeof proc.rss_bytes === 'number'
                              ? `${(proc.rss_bytes / (1024 * 1024)).toFixed(1)} MB`
                              : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Correlated Logs */}
      <Card>
        <CardHeader>
          <CardTitle>
            {snapshot.logs.length > 0
              ? `Snapshot Logs (${snapshot.logs.length})`
              : `Server Logs Up To Incident Time (${contextLogs.length})`}
          </CardTitle>
          <CardDescription>
            {snapshot.logs.length > 0
              ? 'Logs bundled inside the incident snapshot'
              : 'Fetched via GET /v1/logs for this server prior to the incident timestamp'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {surroundingLogsQ.isLoading && snapshot.logs.length === 0 ? (
            <div className="p-4">
              <TableSkeleton rows={4} cols={3} />
            </div>
          ) : contextLogs.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={FileText}
                title="No correlated logs available"
                description="No log entries were bundled or collected near this incident timestamp."
              />
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800/70 max-h-96 overflow-y-auto">
              {contextLogs.map((entry, idx) => {
                const msg =
                  typeof entry === 'string'
                    ? entry
                    : entry.message || JSON.stringify(entry);
                return (
                  <li key={entry.id || idx} className="px-4 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        {entry.severity && <StatusBadge value={entry.severity} />}
                        {entry.service && (
                          <span className="font-mono text-zinc-300">{entry.service}</span>
                        )}
                      </div>
                      {entry.timestamp && (
                        <span className="font-mono text-zinc-500">
                          {formatTime(entry.timestamp)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 break-all font-mono text-[11px] text-zinc-300">
                      {msg}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Raw JSON Payload Inspector */}
      <details className="rounded-lg border border-zinc-800/90 bg-[#111113]">
        <summary className="cursor-pointer px-4 py-3 text-xs font-medium text-zinc-300 hover:text-zinc-100">
          Inspect Raw Incident Payload JSON
        </summary>
        <div className="border-t border-zinc-800 p-4">
          <pre className="max-h-96 overflow-auto rounded bg-[#09090b] p-3 font-mono text-[11px] text-zinc-300">
            {JSON.stringify(incident, null, 2)}
          </pre>
        </div>
      </details>
    </div>
  );
}
