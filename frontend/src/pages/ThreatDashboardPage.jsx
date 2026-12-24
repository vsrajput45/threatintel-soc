import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Filter, Flame, GitMerge, Search, ShieldAlert } from 'lucide-react';
import { apiRequest, formatFullTimestamp, formatRelativeTime } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { SortableTable } from '../components/ui/SortableTable';
import { CopyIOCButton, IOCTypeBadge, PriorityBadge, RiskScoreMeter, SeverityBadge } from '../components/ui/Badges';

export function ThreatDashboardPage({ onOpenIOC, refreshKey }) {
  const { addToast } = useToast();
  const [viewMode, setViewMode] = useState('all');
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('ALL');
  const [iocType, setIocType] = useState('ALL');
  const [sortBy, setSortBy] = useState('last_seen');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState({ items: [], total: 0, total_pages: 1, filters: {} });

  const fetchTable = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: '12',
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      if (search.trim()) params.set('search', search.trim());
      if (severity !== 'ALL') params.set('severity', severity);
      if (iocType !== 'ALL') params.set('ioc_type', iocType);
      if (viewMode === 'high_priority') params.set('min_sources', '5');
      if (viewMode === 'repeated') params.set('min_sources', '2');

      const res = await apiRequest(`/api/iocs?${params.toString()}`);
      setResult(res);
    } catch (err) {
      addToast(`Could not load indicators: ${err.message}`, 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, search, severity, iocType, viewMode, addToast]);

  useEffect(() => {
    fetchTable();
  }, [fetchTable, refreshKey]);

  const handleSort = (key) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  const columns = [
    {
      key: 'value',
      label: 'IOC Value',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-1.5 max-w-[230px]">
          <p className="font-mono-tabular font-medium text-[var(--text-primary)] truncate" title={row.value}>
            {row.value}
          </p>
          <CopyIOCButton value={row.value} />
        </div>
      ),
    },
    {
      key: 'ioc_type',
      label: 'Type',
      sortable: true,
      render: (row) => <IOCTypeBadge type={row.ioc_type} />,
    },
    {
      key: 'threat_category',
      label: 'Category',
      sortable: true,
      render: (row) => <span className="text-[var(--text-primary)] font-medium">{row.threat_category}</span>,
    },
    {
      key: 'source_count',
      label: 'Sources',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono-tabular font-bold text-[var(--text-primary)]">{row.source_count}</span>
          <PriorityBadge priority={row.priority_level} />
        </div>
      ),
    },
    {
      key: 'source_names',
      label: 'Attribution',
      sortable: false,
      render: (row) => (
        <div className="flex flex-wrap gap-1 max-w-[220px]">
          {row.source_names.slice(0, 2).map((s) => (
            <span
              key={s}
              className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)] truncate max-w-[130px]"
            >
              {s}
            </span>
          ))}
          {row.source_names.length > 2 && (
            <span className="px-1.5 py-0.5 rounded bg-[#00C8FF]/10 text-[#00C8FF] text-[10px] font-mono-tabular">
              +{row.source_names.length - 2}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'risk_score',
      label: 'Risk',
      sortable: true,
      render: (row) => <RiskScoreMeter score={row.risk_score} />,
    },
    {
      key: 'severity',
      label: 'Severity',
      sortable: true,
      render: (row) => <SeverityBadge severity={row.severity} />,
    },
    {
      key: 'first_seen',
      label: 'First Seen',
      sortable: true,
      render: (row) => (
        <span
          title={formatFullTimestamp(row.first_seen)}
          className="font-mono-tabular text-[11px] text-[var(--text-secondary)]"
        >
          {formatRelativeTime(row.first_seen)}
        </span>
      ),
    },
    {
      key: 'last_seen',
      label: 'Last Seen',
      sortable: true,
      render: (row) => (
        <span
          title={formatFullTimestamp(row.last_seen)}
          className="font-mono-tabular text-[11px] text-[var(--text-secondary)]"
        >
          {formatRelativeTime(row.last_seen)}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenIOC(row.id);
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-default)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)]/60 text-[11px] text-[var(--accent-primary)] cursor-pointer"
        >
          <Eye className="h-3 w-3" />
          Inspect
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[var(--border-subtle)]">
        <div>
          <p className="soc-eyebrow">Detection Stream</p>
          <h1 className="text-lg font-semibold text-[var(--text-primary)] mt-0.5">
            Threat Activity Monitoring
          </h1>
        </div>

        <div className="inline-flex rounded border border-[var(--border-default)] bg-[var(--bg-card)] p-0.5">
          {[
            { id: 'all', label: 'All Indicators', icon: ShieldAlert },
            { id: 'high_priority', label: 'High Priority (>=5)', icon: Flame },
            { id: 'repeated', label: 'Repeated (>=2)', icon: GitMerge },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setViewMode(tab.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#00C8FF]/15 text-[#00C8FF]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3 w-3" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="soc-card rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by IOC, category, tag, or analyst notes..."
            className="w-full h-8 pl-8 pr-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular text-[var(--text-primary)] placeholder:font-sans"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <select
            aria-label="Filter by severity"
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            className="h-8 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
          >
            <option value="ALL">All Severities</option>
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            aria-label="Filter by IOC type"
            value={iocType}
            onChange={(e) => {
              setIocType(e.target.value);
              setPage(1);
            }}
            className="h-8 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
          >
            <option value="ALL">All Types</option>
            {['IPv4', 'IPv6', 'Domain', 'URL', 'MD5', 'SHA1', 'SHA256', 'Email'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      <SortableTable
        caption="Threat Activity Monitoring Indicator Table"
        columns={columns}
        rows={result.items}
        sortBy={sortBy}
        sortDir={sortDir}
        onSort={handleSort}
        onRowClick={(row) => onOpenIOC(row.id)}
        emptyTitle="No indicators match these filters"
        emptyDescription="Clear your search filters or add a threat feed to collect indicators."
        emptyAction={
          search || severity !== 'ALL' || iocType !== 'ALL' || viewMode !== 'all'
            ? {
                label: 'Clear Filters',
                onClick: () => {
                  setSearch('');
                  setSeverity('ALL');
                  setIocType('ALL');
                  setViewMode('all');
                  setPage(1);
                },
              }
            : null
        }
        loading={loading}
        page={result.page || page}
        totalPages={result.total_pages || 1}
        totalItems={result.total || 0}
        onPageChange={setPage}
      />
    </div>
  );
}
