import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  FileText,
  Server,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  useGetIncidentsQuery,
  useGetLogsQuery,
  useGetMetricsQuery,
  useGetServersQuery,
  useResolveIncidentMutation,
} from '../store/api/incidentixApi';
import { pushToast } from '../store/slices/toastSlice';
import { useDispatch } from 'react-redux';
import {
  EMPTY_ARRAY,
  formatApiError,
  formatBytes,
  formatPercent,
  formatRelativeTime,
  formatTimeShort,
} from '../utils/formatters';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardGridSkeleton,
  ChartSkeleton,
  EmptyState,
  ErrorBanner,
  MetricBar,
  MetricCard,
  StatusBadge,
  TableSkeleton,
  TelemetryChart,
} from '../components/ui';

export function OverviewPage({ onNavigate }) {
  const dispatch = useDispatch();

  const serversQ = useGetServersQuery(undefined, { pollingInterval: 10000 });
  const incidentsQ = useGetIncidentsQuery({ limit: 100 }, { pollingInterval: 15000 });
  const metricsQ = useGetMetricsQuery({ limit: 200 }, { pollingInterval: 10000 });
  const logsQ = useGetLogsQuery({ limit: 25 }, { pollingInterval: 15000 });
  const [resolveIncident, { isLoading: isResolving }] = useResolveIncidentMutation();

  const servers = serversQ.data ?? EMPTY_ARRAY;
  const incidents = incidentsQ.data ?? EMPTY_ARRAY;
  const metrics = metricsQ.data ?? EMPTY_ARRAY;
  const logs = logsQ.data ?? EMPTY_ARRAY;

  const serverLookup = useMemo(() => {
    const map = {};
    for (const s of servers) map[s.id] = s.name;
    return map;
  }, [servers]);

  const latestMetricByServer = useMemo(() => {
    const map = {};
    for (const m of metrics) {
      if (!map[m.server_id]) {
        map[m.server_id] = m;
      }
    }
    return map;
  }, [metrics]);

  const onlineCount = servers.filter((s) => s.online).length;
  const offlineCount = servers.length - onlineCount;
  const activeIncidents = incidents.filter((i) => i.status !== 'solved');
  const resolvedIncidents = incidents.filter((i) => i.status === 'solved');
  const errorLogsCount = logs.filter((l) => {
    const sev = String(l.severity || '').toLowerCase();
    return ['error', 'err', 'crit', 'critical', 'emerg', 'alert'].includes(sev);
  }).length;

  // Pick metrics for the first online server (or first server with samples) for the overview chart
  const featuredServer = useMemo(() => {
    return (
      servers.find((s) => s.online && metrics.some((m) => m.server_id === s.id)) ||
      servers.find((s) => metrics.some((m) => m.server_id === s.id)) ||
      servers[0] ||
      null
    );
  }, [servers, metrics]);

  const featuredMetrics = useMemo(() => {
    if (!featuredServer) return metrics;
    return metrics.filter((m) => m.server_id === featuredServer.id);
  }, [metrics, featuredServer]);

  const handleResolve = async (incidentId) => {
    try {
      await resolveIncident(incidentId).unwrap();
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

  const anyInitialLoading =
    serversQ.isLoading && incidentsQ.isLoading && metricsQ.isLoading;

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      {anyInitialLoading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Registered Servers"
            value={serversQ.isError ? '—' : servers.length}
            subvalue={
              serversQ.isError
                ? 'Unavailable'
                : `${onlineCount} online · ${offlineCount} offline`
            }
            icon={Server}
          />
          <MetricCard
            label="Active Incidents"
            value={incidentsQ.isError ? '—' : activeIncidents.length}
            subvalue={
              incidentsQ.isError
                ? 'Unavailable'
                : activeIncidents.length === 0
                  ? 'All systems within thresholds'
                  : 'Open, investigating, or reported'
            }
            statusTone={activeIncidents.length > 0 ? 'critical' : 'neutral'}
            icon={AlertOctagon}
          />
          <MetricCard
            label="Resolved Incidents"
            value={incidentsQ.isError ? '—' : resolvedIncidents.length}
            subvalue="From latest 100 queried records"
            icon={CheckCircle2}
          />
          <MetricCard
            label="Recent Log Stream"
            value={logsQ.isError ? '—' : logs.length}
            subvalue={
              logsQ.isError
                ? 'Unavailable'
                : `${errorLogsCount} error/critical entries in batch`
            }
            icon={FileText}
          />
        </div>
      )}

      {/* Telemetry & Active Incidents Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          {metricsQ.isLoading ? (
            <ChartSkeleton heightClass="h-52" />
          ) : metricsQ.isError ? (
            <ErrorBanner
              title="Telemetry overview unavailable"
              message={formatApiError(metricsQ.error)}
              onRetry={metricsQ.refetch}
            />
          ) : (
            <TelemetryChart
              title={
                featuredServer
                  ? `CPU Telemetry — ${featuredServer.name}`
                  : 'Fleet CPU Telemetry'
              }
              subtitle="Latest samples"
              samples={featuredMetrics}
              valueKey="cpu"
              threshold={featuredServer?.cpu_max}
              serverLookup={serverLookup}
              heightClass="h-52"
              emptyText="No CPU heartbeats recorded yet. Register and start an agent to begin streaming."
            />
          )}
        </div>

        <div className="xl:col-span-5">
          <Card className="h-full">
            <CardHeader
              action={
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => onNavigate('/incidents')}
                >
                  View all
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Button>
              }
            >
              <CardTitle>Active Incidents</CardTitle>
              <CardDescription>
                Unresolved host threshold or HTTP burst events
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {incidentsQ.isLoading ? (
                <div className="p-4">
                  <TableSkeleton rows={4} cols={3} />
                </div>
              ) : incidentsQ.isError ? (
                <div className="p-4">
                  <ErrorBanner
                    title="Could not load incidents"
                    message={formatApiError(incidentsQ.error)}
                    onRetry={incidentsQ.refetch}
                  />
                </div>
              ) : activeIncidents.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={CheckCircle2}
                    title="No active incidents"
                    description="No open, investigating, or reported incidents detected across your servers."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-zinc-800/70">
                  {activeIncidents.slice(0, 5).map((inc) => (
                    <li
                      key={inc.id}
                      className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-zinc-900/40"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigate(`/incidents/${inc.id}`)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge value={inc.severity} />
                          <StatusBadge value={inc.status} />
                          <span className="truncate font-mono text-xs font-medium text-zinc-200">
                            {inc.type}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-zinc-500">
                          {serverLookup[inc.server_id] || inc.server_id} · Detected{' '}
                          {formatRelativeTime(inc.detected_at || inc.timestamp)}
                        </p>
                      </button>
                      <Button
                        variant="secondary"
                        size="xs"
                        disabled={isResolving}
                        onClick={() => handleResolve(inc.id)}
                      >
                        Resolve
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Host Fleet & Recent Logs */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <Card>
            <CardHeader
              action={
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => onNavigate('/servers')}
                >
                  Manage fleet
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Button>
              }
            >
              <CardTitle>Monitored Hosts</CardTitle>
              <CardDescription>
                Live heartbeat state and latest reported CPU, memory, and disk utilization
              </CardDescription>
            </CardHeader>
            <CardContent>
              {serversQ.isLoading ? (
                <TableSkeleton rows={4} cols={4} />
              ) : serversQ.isError ? (
                <ErrorBanner
                  title="Failed to load server inventory"
                  message={formatApiError(serversQ.error)}
                  onRetry={serversQ.refetch}
                />
              ) : servers.length === 0 ? (
                <EmptyState
                  icon={Server}
                  title="No servers registered"
                  description="Register a Linux host to generate an agent token and start collecting telemetry."
                  action={
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onNavigate('/servers')}
                    >
                      Register First Server
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {servers.slice(0, 6).map((srv) => {
                    const latest = latestMetricByServer[srv.id];
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => onNavigate(`/servers/${srv.id}`)}
                        className="rounded-md border border-zinc-800/80 bg-[#09090b] p-3 text-left transition-colors hover:border-zinc-700 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-zinc-100">
                            {srv.name}
                          </span>
                          <StatusBadge value={srv.online ? 'online' : 'offline'} />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                          <span>Preset: {srv.preset || 'standard'}</span>
                          <span>Heartbeat {formatRelativeTime(srv.last_seen_at)}</span>
                        </div>
                        <div className="mt-3 space-y-2">
                          <MetricBar
                            label="CPU"
                            value={latest?.cpu ?? 0}
                            threshold={srv.cpu_max}
                          />
                          <MetricBar
                            label={`RAM (${formatBytes(srv.total_ram)})`}
                            value={latest?.ram ?? 0}
                            threshold={srv.memory_max}
                          />
                          <MetricBar
                            label={`Disk (${formatBytes(srv.total_space)})`}
                            value={latest?.space ?? 0}
                            threshold={srv.disk_max}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="xl:col-span-5">
          <Card className="h-full">
            <CardHeader
              action={
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => onNavigate('/logs')}
                >
                  Open explorer
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Button>
              }
            >
              <CardTitle>Recent Activity & Logs</CardTitle>
              <CardDescription>Latest journald and HTTP events</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {logsQ.isLoading ? (
                <div className="p-4">
                  <TableSkeleton rows={5} cols={3} />
                </div>
              ) : logsQ.isError ? (
                <div className="p-4">
                  <ErrorBanner
                    title="Could not load recent logs"
                    message={formatApiError(logsQ.error)}
                    onRetry={logsQ.refetch}
                  />
                </div>
              ) : logs.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={Activity}
                    title="No recent logs"
                    description="Waiting for journald or HTTP access logs from connected agents."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-zinc-800/70">
                  {logs.slice(0, 7).map((entry) => (
                    <li key={entry.id} className="px-4 py-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <StatusBadge value={entry.severity || 'info'} />
                          <span className="truncate font-mono text-zinc-300">
                            {entry.service || entry.source || 'system'}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-zinc-500 tabular-nums">
                          {formatTimeShort(entry.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-zinc-400">
                        {entry.message || '—'}
                      </p>
                      <p className="mt-0.5 text-[10px] text-zinc-600">
                        {serverLookup[entry.server_id] || entry.server_id} ·{' '}
                        {entry.data?.cpu !== undefined
                          ? `CPU ${formatPercent(entry.data.cpu)}`
                          : entry.source || 'journald'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
