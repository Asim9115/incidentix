import { ChevronDown, ChevronRight, FileText, Search } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import {
  useGetLogsQuery,
  useGetServersQuery,
  useLazyGetLogsQuery,
} from '../store/api/incidentixApi';
import { EMPTY_ARRAY, formatApiError, formatTime } from '../utils/formatters';
import {
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  StatusBadge,
  Table,
  TableContainer,
  TableHead,
  TableSkeleton,
} from '../components/ui';

const TIME_WINDOWS = [
  { value: 'all', label: 'Any loaded time' },
  { value: '15m', label: 'Last 15 minutes' },
  { value: '1h', label: 'Last hour' },
  { value: '24h', label: 'Last 24 hours' },
];

export function LogsPage() {
  const [serverId, setServerId] = useState('');
  const [severity, setSeverity] = useState('');
  const [service, setService] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [timeWindow, setTimeWindow] = useState('all');
  const [windowAnchor, setWindowAnchor] = useState(() => Date.now());
  const [limit, setLimit] = useState(100);
  const [expandedId, setExpandedId] = useState(null);

  const [olderPages, setOlderPages] = useState([]);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [olderError, setOlderError] = useState('');

  const serversQ = useGetServersQuery(undefined, { pollingInterval: 10000 });
  const servers = serversQ.data ?? EMPTY_ARRAY;

  const serverLookup = useMemo(() => {
    const map = {};
    for (const s of servers) map[s.id] = s.name;
    return map;
  }, [servers]);

  const logsQ = useGetLogsQuery({
    serverId,
    severity,
    service: service.trim(),
    q: appliedSearch,
    limit,
  });
  const [fetchOlderLogs, { isFetching: isLoadingOlder }] = useLazyGetLogsQuery();

  const resetPagination = () => {
    setOlderPages([]);
    setHasMoreOlder(true);
    setOlderError('');
    setExpandedId(null);
  };

  const firstPage = logsQ.data ?? EMPTY_ARRAY;

  const combinedLogs = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const entry of [...firstPage, ...olderPages]) {
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push(entry);
    }
    if (timeWindow === 'all') return out;
    const msMap = {
      '15m': 15 * 60 * 1000,
      '1h': 60 * 60 * 1000,
      '24h': 24 * 60 * 60 * 1000,
    };
    const cutoff = windowAnchor - (msMap[timeWindow] || 0);
    return out.filter((item) => {
      const ts = new Date(item.timestamp).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    });
  }, [firstPage, olderPages, timeWindow, windowAnchor]);

  const oldestCursor = useMemo(() => {
    const source = olderPages.length > 0 ? olderPages : firstPage;
    if (source.length === 0) return null;
    return source[source.length - 1]?.timestamp || null;
  }, [firstPage, olderPages]);

  const canLoadMore =
    !logsQ.isLoading &&
    !logsQ.isError &&
    firstPage.length > 0 &&
    hasMoreOlder &&
    Boolean(oldestCursor);

  const handleLoadOlder = async () => {
    if (!oldestCursor || isLoadingOlder) return;
    setOlderError('');
    try {
      const batch = await fetchOlderLogs({
        serverId,
        severity,
        service: service.trim(),
        q: appliedSearch,
        before: oldestCursor,
        limit,
      }).unwrap();
      if (!Array.isArray(batch) || batch.length === 0) {
        setHasMoreOlder(false);
        return;
      }
      setOlderPages((prev) => [...prev, ...batch]);
      if (batch.length < limit) {
        setHasMoreOlder(false);
      }
    } catch (err) {
      setOlderError(formatApiError(err, 'Failed to load older logs.'));
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    resetPagination();
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="space-y-6">
      <section aria-label="Log filters" className="border-y border-zinc-800 py-3">
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <Select
                label="Server"
                value={serverId}
                onChange={(e) => {
                  resetPagination();
                  setServerId(e.target.value);
                }}
                options={[
                  { value: '', label: 'All servers' },
                  ...servers.map((s) => ({ value: s.id, label: s.name })),
                ]}
              />

              <Select
                label="Severity"
                value={severity}
                onChange={(e) => {
                  resetPagination();
                  setSeverity(e.target.value);
                }}
                options={[
                  { value: '', label: 'All severities' },
                  { value: 'emerg', label: 'Emergency' },
                  { value: 'alert', label: 'Alert' },
                  { value: 'crit', label: 'Critical' },
                  { value: 'error', label: 'Error' },
                  { value: 'warn', label: 'Warning' },
                  { value: 'notice', label: 'Notice' },
                  { value: 'info', label: 'Info' },
                  { value: 'debug', label: 'Debug' },
                ]}
              />

              <Input
                label="Service"
                placeholder="nginx, sshd, systemd..."
                value={service}
                onChange={(e) => {
                  resetPagination();
                  setService(e.target.value);
                }}
              />

              <Select
                label="Time range"
                value={timeWindow}
                onChange={(e) => {
                  setTimeWindow(e.target.value);
                  setWindowAnchor(Date.now());
                }}
                options={TIME_WINDOWS}
              />

              <div className="sm:col-span-2">
                <Input
                  label="Message contains"
                  placeholder="timeout, 502, oom-killer..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  rightSlot={
                    <button
                      type="submit"
                      aria-label="Run log search"
                      className="rounded p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  }
                />
              </div>
            </div>

            <p className="text-[11px] leading-5 text-zinc-600">
              Time range applies to loaded entries. Load older logs to extend the range.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 tabular-nums">
                <span>
                  Loaded: <strong className="text-zinc-100">{logsQ.isLoading ? '—' : logsQ.isError ? 'Unavailable' : combinedLogs.length}</strong> entries
                </span>
                <Select
                  aria-label="Page batch size"
                  value={String(limit)}
                  onChange={(e) => {
                    resetPagination();
                    setLimit(Number(e.target.value));
                  }}
                  className="w-28"
                  options={[
                    { value: '50', label: '50 / page' },
                    { value: '100', label: '100 / page' },
                    { value: '200', label: '200 / page' },
                    { value: '500', label: '500 / page' },
                  ]}
                />
              </div>

              <div className="flex items-center gap-2">
                {(serverId || severity || service || appliedSearch || searchInput || timeWindow !== 'all') && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      resetPagination();
                      setServerId('');
                      setSeverity('');
                      setService('');
                      setSearchInput('');
                      setAppliedSearch('');
                      setTimeWindow('all');
                    }}
                  >
                    Clear filters
                  </Button>
                )}
                <Button type="submit" variant="secondary" size="xs">
                  Search logs
                </Button>
              </div>
            </div>
          </form>
      </section>

      {/* Log Stream Table */}
      {logsQ.isLoading ? (
        <TableSkeleton rows={8} cols={5} />
      ) : logsQ.isError ? (
        <ErrorBanner
          title="Could not fetch logs"
          message={formatApiError(logsQ.error)}
          onRetry={logsQ.refetch}
        />
      ) : combinedLogs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No log entries matched"
          description="Adjust severity, service, or text filters, or load older logs if available."
        />
      ) : (
        <div className="space-y-3">
          <TableContainer>
            <Table>
              <TableHead>
                <tr>
                  <th scope="col" className="w-8 px-2.5 py-2.5" aria-label="Expand" />
                  <th scope="col" className="px-3 py-2.5">Timestamp</th>
                  <th scope="col" className="px-3 py-2.5">Severity</th>
                  <th scope="col" className="px-3 py-2.5">Server / Service</th>
                  <th scope="col" className="px-3 py-2.5">Message</th>
                </tr>
              </TableHead>
              <tbody className="divide-y divide-zinc-800/70">
                {combinedLogs.map((entry) => {
                  const isExpanded = expandedId === entry.id;
                  return (
                    <Fragment key={entry.id}>
                      <tr className="hover:bg-zinc-900/40">
                        <td className="px-2.5 py-2.5 text-zinc-500">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} details for log from ${entry.service || entry.source || 'system'}`}
                            onClick={() => setExpandedId((prev) => (prev === entry.id ? null : entry.id))}
                            className="rounded p-0.5 hover:text-zinc-200 cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                          {formatTime(entry.timestamp)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <StatusBadge value={entry.severity || 'info'} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="font-medium text-zinc-200">
                            {serverLookup[entry.server_id] || entry.server_id}
                          </div>
                          <div className="font-mono text-[10px] text-zinc-500">
                            {entry.service || entry.source || 'system'}
                          </div>
                        </td>
                        <td className="max-w-xl px-3 py-2.5 font-mono text-[11px] text-zinc-300">
                          <div className="truncate">{entry.message || '—'}</div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#09090b]">
                          <td colSpan={5} className="px-4 py-3">
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                              <div className="space-y-1 text-[11px]">
                                <div className="text-zinc-500">
                                  Log ID:{' '}
                                  <span className="font-mono text-zinc-300">{entry.id}</span>
                                </div>
                                <div className="text-zinc-500">
                                  Source:{' '}
                                  <span className="font-mono text-zinc-300">
                                    {entry.source || '—'}
                                  </span>
                                </div>
                                <div className="text-zinc-500">
                                  Hostname:{' '}
                                  <span className="font-mono text-zinc-300">
                                    {entry.data?.hostname || '—'}
                                  </span>
                                </div>
                                <div className="text-zinc-500">
                                  Cursor:{' '}
                                  <span className="font-mono text-zinc-300 break-all">
                                    {entry.cursor || '—'}
                                  </span>
                                </div>
                              </div>
                              <div>
                                <div className="mb-1 text-[11px] font-medium text-zinc-400">
                                  Structured Metadata (data)
                                </div>
                                <pre className="max-h-48 overflow-auto rounded border border-zinc-800 bg-[#111113] p-2.5 font-mono text-[11px] text-zinc-300">
                                  {JSON.stringify(entry.data || {}, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </Table>
          </TableContainer>

          {olderError && (
            <ErrorBanner
              title="Pagination error"
              message={olderError}
              onRetry={handleLoadOlder}
            />
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-zinc-500">
              Cursor pagination uses backend <code className="text-zinc-400">before</code> timestamp.
            </span>
            {canLoadMore ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleLoadOlder}
                isLoading={isLoadingOlder}
              >
                Load Older Logs
              </Button>
            ) : (
              <span className="text-[11px] text-zinc-600">End of matching log history</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
