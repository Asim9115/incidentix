import { ArrowRight, CheckCircle2, FileText, Server } from 'lucide-react';
import { useMemo } from 'react';
import { useDispatch } from 'react-redux';
import {
  useGetIncidentsQuery,
  useGetLogsQuery,
  useGetMetricsQuery,
  useGetServersQuery,
  useResolveIncidentMutation,
} from '../store/api/incidentixApi';
import { pushToast } from '../store/slices/toastSlice';
import {
  EMPTY_ARRAY,
  formatApiError,
  formatPercent,
  formatRelativeTime,
  formatTimeShort,
} from '../utils/formatters';
import {
  Button,
  EmptyState,
  ErrorBanner,
  StatusBadge,
  Table,
  TableContainer,
  TableHead,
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
  const serverLookup = useMemo(() => Object.fromEntries(servers.map((server) => [server.id, server.name])), [servers]);
  const latestByServer = useMemo(() => {
    const result = {};
    for (const metric of metrics) if (!result[metric.server_id]) result[metric.server_id] = metric;
    return result;
  }, [metrics]);
  const activeIncidents = incidents.filter((incident) => incident.status !== 'solved');
  const onlineCount = servers.filter((server) => server.online).length;
  const featuredServer = servers.find((server) => latestByServer[server.id]) || servers[0] || null;
  const featuredMetrics = featuredServer
    ? metrics.filter((metric) => metric.server_id === featuredServer.id)
    : metrics;

  const handleResolve = async (incidentId) => {
    try {
      await resolveIncident(incidentId).unwrap();
      dispatch(pushToast({ type: 'success', title: 'Incident marked as resolved' }));
    } catch (error) {
      dispatch(pushToast({ type: 'error', title: 'Failed to resolve incident', description: formatApiError(error) }));
    }
  };

  return (
    <div className="space-y-8">
      <section aria-label="Fleet summary" className="grid grid-cols-2 border-y border-zinc-800 sm:grid-cols-4">
        <SummaryItem label="Servers" value={serversQ.isLoading || serversQ.isError ? '—' : servers.length} note={serversQ.isLoading ? 'Loading inventory' : serversQ.isError ? 'Inventory unavailable' : `${onlineCount} online`} />
        <SummaryItem label="Active incidents" value={incidentsQ.isLoading || incidentsQ.isError ? '—' : activeIncidents.length} note={incidentsQ.isLoading ? 'Loading incidents' : incidentsQ.isError ? 'Incident query unavailable' : 'Among latest 100 queried'} />
        <SummaryItem label="Metric samples" value={metricsQ.isLoading || metricsQ.isError ? '—' : metrics.length} note={metricsQ.isLoading ? 'Loading telemetry' : metricsQ.isError ? 'Telemetry unavailable' : 'Latest 200 queried'} />
        <SummaryItem label="Recent logs" value={logsQ.isLoading || logsQ.isError ? '—' : logs.length} note={logsQ.isLoading ? 'Loading logs' : logsQ.isError ? 'Log query unavailable' : 'Latest 25 queried'} />
      </section>

      <section className="grid gap-8 xl:grid-cols-[1.15fr_.85fr]">
        <div className="min-w-0">
          <SectionHeading title="CPU history" detail={featuredServer?.name || 'No registered host'} action="Metrics" onAction={() => onNavigate('/metrics')} />
          {metricsQ.isLoading ? <TableSkeleton rows={4} cols={3} /> : metricsQ.isError ? (
            <ErrorBanner title="Telemetry unavailable" message={formatApiError(metricsQ.error)} onRetry={metricsQ.refetch} />
          ) : (
            <TelemetryChart
              title={featuredServer ? `CPU · ${featuredServer.name}` : 'CPU · Fleet'}
              samples={featuredMetrics}
              valueKey="cpu"
              threshold={featuredServer?.cpu_max}
              serverLookup={serverLookup}
              heightClass="h-52"
              emptyText="No CPU samples in this query. Start an agent to send telemetry."
            />
          )}
        </div>

        <div className="min-w-0">
          <SectionHeading title="Active incidents" detail="Open, investigating, and reported" action="All incidents" onAction={() => onNavigate('/incidents')} />
          {incidentsQ.isLoading ? <TableSkeleton rows={4} cols={3} /> : incidentsQ.isError ? (
            <ErrorBanner title="Incidents unavailable" message={formatApiError(incidentsQ.error)} onRetry={incidentsQ.refetch} />
          ) : activeIncidents.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No active incidents" description="No unresolved incidents appear in the latest records returned by the API." />
          ) : (
            <ul className="divide-y divide-zinc-800 border-y border-zinc-800">
              {activeIncidents.slice(0, 6).map((incident) => (
                <li key={incident.id} className="flex items-center gap-3 py-3">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" aria-hidden="true" />
                  <button type="button" onClick={() => onNavigate(`/incidents/${incident.id}`)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-mono text-xs text-zinc-200">{incident.type}</span>
                    <span className="mt-1 block truncate text-[11px] text-zinc-500">{serverLookup[incident.server_id] || incident.server_id} · {formatRelativeTime(incident.detected_at || incident.timestamp)}</span>
                  </button>
                  <StatusBadge value={incident.severity} />
                  <Button variant="ghost" size="xs" disabled={isResolving} onClick={() => handleResolve(incident.id)}>Resolve</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="grid gap-8 xl:grid-cols-[1.2fr_.8fr]">
        <div className="min-w-0">
          <SectionHeading title="Server inventory" detail="Latest heartbeat and reported sample" action="Manage servers" onAction={() => onNavigate('/servers')} />
          {serversQ.isLoading ? <TableSkeleton rows={4} cols={5} /> : serversQ.isError ? (
            <ErrorBanner title="Server inventory unavailable" message={formatApiError(serversQ.error)} onRetry={serversQ.refetch} />
          ) : servers.length === 0 ? (
            <EmptyState icon={Server} title="No servers registered" description="Register a Linux host to get an agent token and begin collecting telemetry." action={<Button variant="primary" size="sm" onClick={() => onNavigate('/servers')}>Register server</Button>} />
          ) : (
            <TableContainer>
              <Table>
                <TableHead><tr><th scope="col" className="px-3.5 py-2.5">Server</th><th scope="col" className="px-3.5 py-2.5">Status</th><th scope="col" className="px-3.5 py-2.5 text-right">CPU</th><th scope="col" className="px-3.5 py-2.5 text-right">Memory</th><th scope="col" className="px-3.5 py-2.5 text-right">Disk</th></tr></TableHead>
                <tbody className="divide-y divide-zinc-800/70">
                  {servers.slice(0, 8).map((server) => {
                    const latest = metricsQ.isError ? null : latestByServer[server.id];
                    return <tr key={server.id} className="hover:bg-zinc-900/40">
                      <td className="px-3.5 py-2.5"><button type="button" onClick={() => onNavigate(`/servers/${server.id}`)} className="text-left text-xs font-medium text-zinc-200 hover:text-white">{server.name}</button><span className="mt-0.5 block text-[10px] text-zinc-600">Seen {formatRelativeTime(server.last_seen_at)}</span></td>
                      <td className="px-3.5 py-2.5"><StatusBadge value={server.online ? 'online' : 'offline'} /></td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-xs text-zinc-300">{latest ? formatPercent(latest.cpu) : '—'}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-xs text-zinc-300">{latest ? formatPercent(latest.ram) : '—'}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-xs text-zinc-300">{latest ? formatPercent(latest.space) : '—'}</td>
                    </tr>;
                  })}
                </tbody>
              </Table>
            </TableContainer>
          )}
        </div>

        <div className="min-w-0">
          <SectionHeading title="Recent logs" detail="Latest entries returned by the API" action="Log explorer" onAction={() => onNavigate('/logs')} />
          {logsQ.isLoading ? <TableSkeleton rows={5} cols={3} /> : logsQ.isError ? (
            <ErrorBanner title="Logs unavailable" message={formatApiError(logsQ.error)} onRetry={logsQ.refetch} />
          ) : logs.length === 0 ? (
            <EmptyState icon={FileText} title="No recent logs" description="Waiting for logs from connected agents." />
          ) : (
            <ul className="divide-y divide-zinc-800 border-y border-zinc-800">
              {logs.slice(0, 7).map((entry) => (
                <li key={entry.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-3"><span className="truncate font-mono text-[11px] text-zinc-400">{serverLookup[entry.server_id] || entry.server_id} / {entry.service || entry.source || 'system'}</span><span className="shrink-0 font-mono text-[10px] text-zinc-600">{formatTimeShort(entry.timestamp)}</span></div>
                  <p className="mt-1 line-clamp-2 font-mono text-[11px] leading-5 text-zinc-300">{entry.message || '—'}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function SummaryItem({ label, value, note }) {
  return (
    <div className="border-t border-zinc-800 px-3 py-3 first:border-t-0 sm:border-t-0 sm:px-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-2 font-mono text-2xl font-medium tracking-tight text-zinc-100 tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] leading-4 text-zinc-600">{note}</p>
    </div>
  );
}

function SectionHeading({ title, detail, action, onAction }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-sm font-medium text-zinc-100">{title}</h2>
        <p className="mt-1 text-xs text-zinc-500">{detail}</p>
      </div>
      <button type="button" onClick={onAction} className="inline-flex shrink-0 items-center gap-1 text-xs text-zinc-500 hover:text-zinc-200">
        {action}<ArrowRight className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  );
}
