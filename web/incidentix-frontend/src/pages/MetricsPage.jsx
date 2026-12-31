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
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
  { key: '15m', label: '15m' },
  { key: '1h', label: '1h' },
  { key: '6h', label: '6h' },
  { key: '24h', label: '24h' },
  { key: '7d', label: '7d' },
  { key: 'all', label: 'All' },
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

  const handleRangeChange = (key) => {
    setRangeKey(key);
    setRangeAnchor(Date.now());
  };

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <Select
              label="Target Server"
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              className="w-52"
              options={[
                { value: '', label: 'All servers' },
                ...servers.map((s) => ({
                  value: s.id,
                  label: `${s.name} (${s.online ? 'online' : 'offline'})`,
                })),
              ]}
            />

            <Select
              label="Sample Cap"
              value={String(limit)}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="w-32"
              options={[
                { value: '100', label: '100 pts' },
                { value: '200', label: '200 pts' },
                { value: '500', label: '500 pts' },
                { value: '1000', label: '1000 pts' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-300">
              Time Window (UTC/Local)
            </span>
            <div
              role="group"
              aria-label="Metrics time window"
              className="inline-flex rounded-md border border-zinc-800 bg-[#09090b] p-0.5"
            >
              {TIME_RANGES.map((r) => {
                const active = rangeKey === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => handleRangeChange(r.key)}
                    aria-pressed={active}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {servers.length > 1 && !serverId && (
        <p className="text-[11px] text-zinc-500">
          Viewing combined fleet samples. Select a single server above to overlay its configured
          CPU, memory, and disk alert threshold lines.
        </p>
      )}

      {/* Charts */}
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
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <TelemetryChart
            title="CPU Utilization (%)"
            samples={metrics}
            valueKey="cpu"
            threshold={selectedServer?.cpu_max}
            serverLookup={serverLookup}
            color="#f4f4f5"
            fillColor="rgba(244, 244, 245, 0.08)"
          />
          <TelemetryChart
            title="Memory Utilization (%)"
            samples={metrics}
            valueKey="ram"
            threshold={selectedServer?.memory_max}
            serverLookup={serverLookup}
            color="#38bdf8"
            fillColor="rgba(56, 189, 248, 0.08)"
          />
          <TelemetryChart
            title="Disk Utilization (%)"
            samples={metrics}
            valueKey="space"
            threshold={selectedServer?.disk_max}
            serverLookup={serverLookup}
            color="#fbbf24"
            fillColor="rgba(251, 191, 36, 0.08)"
          />
        </div>
      )}

      {/* Raw Sample Table */}
      <Card>
        <CardHeader>
          <CardTitle>Telemetry Samples ({metrics.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {metricsQ.isLoading ? (
            <div className="p-4">
              <TableSkeleton rows={6} cols={5} />
            </div>
          ) : metrics.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={Activity}
                title="No metric samples in selected range"
                description="Try expanding the time window or verify that your Linux agent is sending heartbeats."
              />
            </div>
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
        </CardContent>
      </Card>
    </div>
  );
}
