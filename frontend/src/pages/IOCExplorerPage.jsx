import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
import { apiRequest, formatFullTimestamp, formatRelativeTime } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { SortableTable } from '../components/ui/SortableTable';
import {
  CopyIOCButton,
  IOCTypeBadge,
  PriorityBadge,
  RiskScoreMeter,
  SeverityBadge,
  ValidationBadge,
} from '../components/ui/Badges';

export function IOCExplorerPage({ initialSearch = '', onOpenIOC, refreshKey }) {
  const { addToast } = useToast();
  const [search, setSearch] = useState(initialSearch);
  const [iocType, setIocType] = useState('ALL');
  const [severity, setSeverity] = useState('ALL');
  const [source, setSource] = useState('ALL');
  const [validationStatus, setValidationStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('risk_score');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ items: [], total: 0, total_pages: 1, filters: { sources: [] } });

  useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
      setPage(1);
    }
  }, [initialSearch]);

  const loadIOCs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: '12',
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      if (search.trim()) params.set('search', search.trim());
      if (iocType !== 'ALL') params.set('ioc_type', iocType);
      if (severity !== 'ALL') params.set('severity', severity);
      if (source !== 'ALL') params.set('source', source);
      if (validationStatus !== 'ALL') params.set('validation_status', validationStatus);

      const res = await apiRequest(`/api/iocs?${params.toString()}`);
      setData(res);
    } catch (err) {
      addToast(err.message, 'error', 'IOC Query Failed');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, search, iocType, severity, source, validationStatus, addToast]);

  useEffect(() => {
    loadIOCs();
  }, [loadIOCs, refreshKey]);

  const handleSort = (key) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setIocType('ALL');
    setSeverity('ALL');
    setSource('ALL');
    setValidationStatus('ALL');
    setPage(1);
  };

  const columns = [
    {
      key: 'value',
      label: 'Indicator Value',
      sortable: true,
      render: (row) => (
        <div className="max-w-[260px]">
          <div className="flex items-center gap-1.5">
            <p className="font-mono-tabular font-medium text-[var(--text-primary)] truncate" title={row.value}>
              {row.value}
            </p>
            <CopyIOCButton value={row.value} />
          </div>
          <p className="text-[10px] font-mono-tabular text-[var(--text-muted)]">
            {row.occurrence_count} sightings • {row.correlation_confidence}
          </p>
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
      key: 'validation_status',
      label: 'Validation',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <ValidationBadge status={row.validation_status} />
          {row.false_positive && (
            <span className="text-[10px] font-mono-tabular px-1 py-0.5 rounded bg-[#8493AA]/15 text-[var(--text-secondary)]">
              FP
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'threat_category',
      label: 'Category',
      sortable: true,
    },
    {
      key: 'source_count',
      label: 'Sources & Dedup',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#00D68F]">
            <CheckCircle2 className="h-3 w-3" />
            {row.source_count}
          </span>
          <PriorityBadge priority={row.priority_level} />
        </div>
      ),
    },
    {
      key: 'risk_score',
      label: 'Score',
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
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[var(--border-subtle)]">
        <div>
          <p className="soc-eyebrow">Indicator Search</p>
          <h1 className="text-lg font-semibold text-[var(--text-primary)] mt-0.5">
            IOC Explorer
          </h1>
        </div>

        <div className="inline-flex flex-wrap rounded border border-[var(--border-default)] bg-[var(--bg-card)] p-0.5">
          {['ALL', 'IPv4', 'IPv6', 'Domain', 'URL', 'MD5', 'SHA1', 'SHA256', 'Email'].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setIocType(type);
                setPage(1);
              }}
              className={`px-2 py-1 rounded-xs text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                iocType === type
                  ? 'bg-[#00C8FF]/15 text-[#00C8FF] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      <div className="soc-card rounded-md p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
        <div className="relative md:col-span-5">
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search indicator value, tag, or analyst note..."
            className="w-full h-8 pl-8 pr-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular text-[var(--text-primary)] placeholder:font-sans"
          />
        </div>

        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
          className="md:col-span-2 h-8 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
        >
          <option value="ALL">All Severities</option>
          {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          aria-label="Filter by feed source"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
          className="md:col-span-3 h-8 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
        >
          <option value="ALL">All Feed Sources</option>
          {(data.filters?.sources || []).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <div className="md:col-span-2 flex items-center gap-2">
          <select
            aria-label="Filter by validation status"
            value={validationStatus}
            onChange={(e) => {
              setValidationStatus(e.target.value);
              setPage(1);
            }}
            className="flex-1 h-8 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
          >
            <option value="ALL">All Status</option>
            {['VALID', 'PRIVATE_IP', 'WHITELISTED', 'MALFORMED'].map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetFilters}
            title="Reset filters"
            className="h-8 px-2 rounded border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <SortableTable
        caption="IOC Explorer Search Results"
        columns={columns}
        rows={data.items}
        sortBy={sortBy}
        sortDir={sortDir}
        onSort={handleSort}
        onRowClick={(row) => onOpenIOC(row.id)}
        emptyTitle="No matching indicators"
        emptyDescription="Clear active filters or add a threat feed to collect IOCs."
        emptyAction={
          search || iocType !== 'ALL' || severity !== 'ALL' || source !== 'ALL' || validationStatus !== 'ALL'
            ? { label: 'Reset Filters', onClick: resetFilters }
            : null
        }
        loading={loading}
        page={data.page || page}
        totalPages={data.total_pages || 1}
        totalItems={data.total || 0}
        onPageChange={setPage}
      />
    </div>
  );
}
