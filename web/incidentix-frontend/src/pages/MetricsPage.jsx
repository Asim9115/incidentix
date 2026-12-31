import { Activity } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useGetMetricsQuery, useGetServersQuery } from '../store/api/incidentixApi';
import {
  EMPTY_ARRAY,
  formatApiError,
  formatPercent,
  formatTime,
  getRangeBounds,
} from '../utils/formatters';
import {
  ChartSkeleton,
  EmptyState,
  ErrorBanner,
  Select,
  Table,
  TableContainer,
  TableHead,
  TableSkeleton,
  TelemetryChart,
} from '../components/ui';

const TIME_RANGES = [
  { key: '15m', label: '15 min' },
  { key: '1h', label: '1 hour' },
  { key: '6h', label: '6 hours' },
  { key: '24h', label: '24 hours' },
  { key: '7d', label: '7 days' },
  { key: 'all', label: 'All time' },
];

export function MetricsPage() {
  const [serverId, setServerId] = useState('');
  const [rangeKey, setRangeKey] = useState('24h');
  const [limit, setLimit] = useState(200);
  // Keep timestamp bucket stable per rangeKey selection until user clicks range or refreshes
  const [rangeAnchor, setRangeAnchor] = useState(() => Date.now());

  const serversQ = useGetServersQuery(undefined, { pollingInterval: 10000 });
  const servers = serversQ.data ?? EMPTY_ARRAY;

  const bounds = useMemo(() => {
    void rangeAnchor;
    return getRangeBounds(rangeKey);
  }, [rangeKey, rangeAnchor]);

  const metricsQ = useGetMetricsQuery(
    {
      serverId,
      from: bounds.from,
      to: bounds.to,
      limit,
    },
    { pollingInterval: 30000 }
  );

  const metrics = metricsQ.data || [];

  const serverLookup = useMemo(() => {
    const map = {};
    for (const s of servers) map[s.id] = s.name;
    return map;
  }, [servers]);

  const selectedServer = useMemo(
    () => servers.find((s) => s.id === serverId) || null,
    [servers, serverId]
  );
  const chartServer = selectedServer || (servers.length === 1 ? servers[0] : null);
  const chartSamples = chartServer
    ? metrics.filter((metric) => metric.server_id === chartServer.id)
    : metrics;

  const handleRangeChange = (key) => {
    setRangeKey(key);
    setRangeAnchor(Date.now());
  };

  return (
    <div className="space-y-6">
      <section aria-label="Metric query controls" className="flex flex-col gap-4 border-y border-zinc-800 py-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <Select
              label="Server"
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              className="w-56"
              options={[
                { value: '', label: 'All servers' },
                ...servers.map((s) => ({
                  value: s.id,
                  label: `${s.name} (${s.online ? 'online' : 'offline'})`,
                })),
              ]}
            />

            <Select
              label="Maximum samples"
              value={String(limit)}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="w-36"
              options={[
                { value: '100', label: '100' },
                { value: '200', label: '200' },
                { value: '500', label: '500' },
                { value: '1000', label: '1,000' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-300">
              Time range · local time
            </span>
            <div
              role="group"
              aria-label="Metrics time window"
              className="flex flex-wrap gap-1"
            >
              {TIME_RANGES.map((r) => {
                const active = rangeKey === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => handleRangeChange(r.key)}
                    aria-pressed={active}
                    className={`border-b px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-zinc-200 text-zinc-100'
                        : 'border-transparent text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>
      </section>

      {metricsQ.isLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartSkeleton />
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      ) : metricsQ.isError ? (
        <ErrorBanner
          title="Failed to load telemetry series"
          message={formatApiError(metricsQ.error)}
          onRetry={metricsQ.refetch}
        />
      ) : serversQ.isLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartSkeleton />
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      ) : serversQ.isError ? (
        <ErrorBanner
          title="Could not load server inventory"
          message={formatApiError(serversQ.error)}
          onRetry={serversQ.refetch}
        />
      ) : servers.length > 1 && !serverId ? (
        <div className="border-y border-zinc-800 py-5">
          <h2 className="text-sm font-medium text-zinc-200">Choose a server to plot its history</h2>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            Fleet samples remain available in the table below. A single time-series line needs one server’s measurements.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <TelemetryChart
            title={`CPU · ${chartServer?.name || 'Server'}`}
            samples={chartSamples}
            valueKey="cpu"
            threshold={chartServer?.cpu_max}
            serverLookup={serverLookup}
            color="#f4f4f5"
            fillColor="rgba(244, 244, 245, 0.08)"
          />
          <TelemetryChart
            title={`Memory · ${chartServer?.name || 'Server'}`}
            samples={chartSamples}
            valueKey="ram"
            threshold={chartServer?.memory_max}
            serverLookup={serverLookup}
            color="#a1a1aa"
            fillColor="rgba(161, 161, 170, 0.06)"
          />
          <TelemetryChart
            title={`Disk · ${chartServer?.name || 'Server'}`}
            samples={chartSamples}
            valueKey="space"
            threshold={chartServer?.disk_max}
            serverLookup={serverLookup}
            color="#71717a"
            fillColor="rgba(113, 113, 122, 0.06)"
          />
        </div>
      )}

      <section>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-zinc-100">Returned samples</h2>
          <span className="text-[11px] text-zinc-500 tabular-nums">{metricsQ.isLoading ? 'Loading' : metricsQ.isError ? 'Unavailable' : `${metrics.length} rows returned · showing up to 50`}</span>
        </div>
          {metricsQ.isLoading ? (
            <TableSkeleton rows={6} cols={5} />
          ) : metrics.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No metric samples in selected range"
              description="Try expanding the time window or verify that your Linux agent is sending heartbeats."
            />
          ) : (
            <TableContainer className="border-0 rounded-none">
              <Table>
                <TableHead>
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5">Timestamp</th>
                    <th scope="col" className="px-3.5 py-2.5">Server</th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">CPU</th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">Memory</th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">Disk</th>
                  </tr>
                </TableHead>
                <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                  {metrics.slice(0, 50).map((row) => (
                    <tr key={row.id} className="hover:bg-zinc-900/40">
                      <td className="px-3.5 py-2 font-mono text-zinc-400">
                        {formatTime(row.ts)}
                      </td>
                      <td className="px-3.5 py-2 font-medium text-zinc-200">
                        {serverLookup[row.server_id] || row.server_id}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono text-zinc-200">
                        {formatPercent(row.cpu)}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono text-zinc-200">
                        {formatPercent(row.ram)}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono text-zinc-200">
                        {formatPercent(row.space)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableContainer>
          )}
      </section>
    </div>
  );
}
