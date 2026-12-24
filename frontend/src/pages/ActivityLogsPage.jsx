import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2, Search } from 'lucide-react';
import { apiRequest, formatFullTimestamp, formatRelativeTime } from '../lib/api';
import { useToast } from '../context/ToastContext';

export function ActivityLogsPage({ refreshKey }) {
  const { addToast } = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ items: [], total: 0, total_pages: 1 });

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (category !== 'ALL') params.set('category', category);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      const res = await apiRequest(`/api/logs?${params.toString()}`);
      setData(res);
    } catch (err) {
      addToast(`Could not load activity logs: ${err.message}.`, 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [page, search, category, statusFilter, addToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, refreshKey]);

  const statusColor = (st) => {
    if (st === 'ERROR') return 'text-[#FF4560] bg-[#FF4560]/10 border-[#FF4560]/35';
    if (st === 'WARNING') return 'text-[#FFB020] bg-[#FFB020]/10 border-[#FFB020]/35';
    return 'text-[#00D68F] bg-[#00D68F]/10 border-[#00D68F]/35';
  };

  return (
    <div className="space-y-4">
      <div>
        <span className="soc-eyebrow">Audit Trail</span>
        <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">Activity Logs</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Searchable log of feed imports, sync events, validation failures, correlation runs, and exports.
        </p>
      </div>

      <div className="soc-card rounded-lg p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="relative md:col-span-6">
          <Search className="h-3.5 w-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search summary, actor, or event..."
            className="w-full h-9 pl-8 pr-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="md:col-span-3 h-9 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs"
        >
          <option value="ALL">All Categories</option>
          {['FEED_SYNC', 'VALIDATION', 'CORRELATION', 'BLOCKLIST', 'REPORTING', 'SECURITY', 'INVESTIGATION', 'SETTINGS'].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="md:col-span-3 h-9 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs"
        >
          <option value="ALL">All Statuses</option>
          {['SUCCESS', 'WARNING', 'ERROR'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <section className="soc-card rounded-lg overflow-hidden">
        <div className="divide-y divide-[var(--border-subtle)]">
          {loading ? (
            <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[#00C8FF]" />
              Loading...
            </div>
          ) : data.items.length === 0 ? (
            <p className="p-8 text-center text-xs text-[var(--text-secondary)]">No matching activity events found.</p>
          ) : (
            data.items.map((log) => {
              const expanded = expandedId === log.id;
              return (
                <div key={log.id} className="text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : log.id)}
                    className="w-full text-left px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--bg-card-elevated)]/60 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {expanded ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[#00C8FF] shrink-0" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
                      )}
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold font-mono-tabular ${statusColor(log.status)}`}>
                        {log.status}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] font-mono-tabular text-[10px] text-[#00C8FF]">
                        {log.event_type}
                      </span>
                      <span className="text-[var(--text-primary)] truncate">{log.summary}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                      <span>{log.actor}</span>
                      <span title={formatFullTimestamp(log.timestamp)}>{formatRelativeTime(log.timestamp)}</span>
                    </div>
                  </button>
                  {expanded && (
                    <div className="px-10 pb-3">
                      <pre className="p-3 rounded bg-[#070B14] border border-[var(--border-subtle)] text-[11px] font-mono-tabular text-[#8493AA] overflow-x-auto">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-table-head)] text-[11px] font-mono-tabular text-[var(--text-secondary)]">
          <span>
            PAGE {data.page || page} / {data.total_pages || 1} · {data.total} EVENTS
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2.5 py-1 rounded border border-[var(--border-default)] disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= (data.total_pages || 1)}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-[var(--border-default)] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
