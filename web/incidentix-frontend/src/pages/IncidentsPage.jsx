import { AlertOctagon, CheckCircle2, Eye, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  useGetIncidentsQuery,
  useGetServersQuery,
  useResolveIncidentMutation,
} from '../store/api/incidentixApi';
import { pushToast } from '../store/slices/toastSlice';
import {
  EMPTY_ARRAY,
  formatApiError,
  formatDurationBetween,
  formatRelativeTime,
  formatTime,
  severityRank,
  statusRank,
} from '../utils/formatters';
import {
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  SortableTh,
  StatusBadge,
  Table,
  TableContainer,
  TableHead,
  TableSkeleton,
} from '../components/ui';

export function IncidentsPage({ onNavigate }) {
  const dispatch = useDispatch();
  const [serverId, setServerId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState({ key: 'detected_at', direction: 'desc' });

  const serversQ = useGetServersQuery(undefined, { pollingInterval: 10000 });
  const incidentsQ = useGetIncidentsQuery(
    {
      serverId,
      status: statusFilter,
      severity: severityFilter,
      limit: 200,
    },
    { pollingInterval: 30000 }
  );
  const [resolveIncident, { isLoading: isResolving }] = useResolveIncidentMutation();

  const servers = serversQ.data ?? EMPTY_ARRAY;
  const rawIncidents = incidentsQ.data ?? EMPTY_ARRAY;

  const serverLookup = useMemo(() => {
    const map = {};
    for (const s of servers) map[s.id] = s.name;
    return map;
  }, [servers]);

  const handleSort = (key) => {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'desc' }
    );
  };

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? rawIncidents.filter((inc) => {
          const srvName = (serverLookup[inc.server_id] || '').toLowerCase();
          return (
            String(inc.type || '').toLowerCase().includes(q) ||
            String(inc.fingerprint || '').toLowerCase().includes(q) ||
            String(inc.id || '').toLowerCase().includes(q) ||
            srvName.includes(q)
          );
        })
      : [...rawIncidents];

    list.sort((a, b) => {
      const mul = sort.direction === 'asc' ? 1 : -1;
      if (sort.key === 'severity') {
        return (severityRank(a.severity) - severityRank(b.severity)) * mul;
      }
      if (sort.key === 'status') {
        return (statusRank(a.status) - statusRank(b.status)) * mul;
      }
      if (sort.key === 'type') {
        return String(a.type || '').localeCompare(String(b.type || '')) * mul;
      }
      const ta = new Date(a.detected_at || a.timestamp || 0).getTime();
      const tb = new Date(b.detected_at || b.timestamp || 0).getTime();
      return (ta - tb) * mul;
    });

    return list;
  }, [rawIncidents, searchQuery, serverLookup, sort]);

  const activeCount = rawIncidents.filter((i) => i.status !== 'solved').length;
  const resolvedCount = rawIncidents.filter((i) => i.status === 'solved').length;

  const handleResolve = async (e, incId) => {
    e.stopPropagation();
    try {
      await resolveIncident(incId).unwrap();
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

  return (
    <div className="space-y-6">
      <section aria-label="Incident filters" className="space-y-3 border-y border-zinc-800 py-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              label="Server"
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              options={[
                { value: '', label: 'All servers' },
                ...servers.map((s) => ({ value: s.id, label: s.name })),
              ]}
            />
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'open', label: 'Open' },
                { value: 'investigating', label: 'Investigating' },
                { value: 'reported', label: 'Reported' },
                { value: 'solved', label: 'Resolved' },
              ]}
            />
            <Select
              label="Severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              options={[
                { value: '', label: 'All severities' },
                { value: 'critical', label: 'Critical' },
                { value: 'high', label: 'High' },
                { value: 'warning', label: 'Warning' },
                { value: 'info', label: 'Info' },
              ]}
            />
            <div className="sm:col-span-2">
              <Input
                label="Search incidents"
                placeholder="Type, server, fingerprint..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                rightSlot={
                  <Search className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3 text-xs text-zinc-400 tabular-nums">
            <div className="flex items-center gap-4">
              <span>
                Active in results: <strong className="text-zinc-100">{incidentsQ.isLoading || incidentsQ.isError ? '—' : activeCount}</strong>
              </span>
              <span>
                Resolved in results: <strong className="text-zinc-100">{incidentsQ.isLoading || incidentsQ.isError ? '—' : resolvedCount}</strong>
              </span>
              <span>
                Matches: <strong className="text-zinc-100">{incidentsQ.isLoading || incidentsQ.isError ? '—' : filteredAndSorted.length}</strong>
              </span>
              <span className="text-zinc-600">Up to 200 records queried</span>
            </div>
            {(serverId || statusFilter || severityFilter || searchQuery) && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  setServerId('');
                  setStatusFilter('');
                  setSeverityFilter('');
                  setSearchQuery('');
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
      </section>

      {/* Incidents Table */}
      {incidentsQ.isLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : incidentsQ.isError ? (
        <ErrorBanner
          title="Could not load incidents"
          message={formatApiError(incidentsQ.error)}
          onRetry={incidentsQ.refetch}
        />
      ) : filteredAndSorted.length === 0 ? (
        <EmptyState
          icon={rawIncidents.length === 0 ? CheckCircle2 : AlertOctagon}
          title={
            rawIncidents.length === 0
              ? 'No incidents matching backend query'
              : 'No matching incidents'
          }
          description="Try clearing filters or wait for host agents to report threshold breaches."
        />
      ) : (
        <TableContainer>
          <Table>
            <TableHead>
              <tr>
                <SortableTh
                  label="Incident"
                  sortKey="type"
                  activeSort={sort}
                  onSort={handleSort}
                />
                <th scope="col" className="px-3.5 py-2.5">Affected Server</th>
                <SortableTh
                  label="Severity"
                  sortKey="severity"
                  activeSort={sort}
                  onSort={handleSort}
                />
                <SortableTh
                  label="Status"
                  sortKey="status"
                  activeSort={sort}
                  onSort={handleSort}
                />
                <SortableTh
                  label="Detected"
                  sortKey="detected_at"
                  activeSort={sort}
                  onSort={handleSort}
                />
                <th scope="col" className="px-3.5 py-2.5">Duration</th>
                <th scope="col" className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </TableHead>
            <tbody className="divide-y divide-zinc-800/70">
              {filteredAndSorted.map((inc) => (
                <tr key={inc.id} className="hover:bg-zinc-900/40">
                  <td className="px-3.5 py-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/incidents/${inc.id}`)}
                      className="text-left font-mono text-xs font-medium text-zinc-100 hover:underline cursor-pointer"
                    >
                      {inc.type}
                    </button>
                    {inc.fingerprint && (
                      <div className="mt-0.5 truncate max-w-[240px] font-mono text-[10px] text-zinc-500">
                        fp: {inc.fingerprint}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/servers/${inc.server_id}`)}
                      className="text-zinc-300 hover:text-zinc-100 hover:underline cursor-pointer"
                    >
                      {serverLookup[inc.server_id] || inc.server_id}
                    </button>
                  </td>
                  <td className="px-3.5 py-3">
                    <StatusBadge value={inc.severity} />
                  </td>
                  <td className="px-3.5 py-3">
                    <StatusBadge value={inc.status} />
                  </td>
                  <td className="px-3.5 py-3 tabular-nums">
                    <div className="text-zinc-300">
                      {formatRelativeTime(inc.detected_at || inc.timestamp)}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500">
                      {formatTime(inc.detected_at || inc.timestamp)}
                    </div>
                  </td>
                  <td className="px-3.5 py-3 font-mono text-zinc-400 tabular-nums">
                    {formatDurationBetween(
                      inc.detected_at || inc.timestamp,
                      inc.resolved_at
                    )}
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => onNavigate(`/incidents/${inc.id}`)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Inspect
                      </Button>
                      {inc.status !== 'solved' && (
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={isResolving}
                          onClick={(e) => handleResolve(e, inc.id)}
                        >
                          Resolve
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}
