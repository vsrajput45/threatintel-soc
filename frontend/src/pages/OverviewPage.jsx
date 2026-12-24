import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Database,
  Fingerprint,
  GitMerge,
  Plus,
  RefreshCw,
  Rss,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest, formatFullTimestamp, formatRelativeTime, formatTimestamp } from '../lib/api';
import { useToast } from '../context/ToastContext';
import {
  AnimatedCounter,
  CopyIOCButton,
  FeedStatusBadge,
  IOCTypeBadge,
  RiskScoreMeter,
  SeverityBadge,
  SkeletonCard,
} from '../components/ui/Badges';

const SEVERITY_COLORS = {
  CRITICAL: '#FF4560',
  HIGH: '#FFB020',
  MEDIUM: '#00C8FF',
  LOW: '#00D68F',
  INFO: '#8493AA',
};

const TYPE_COLORS = ['#00C8FF', '#4169FF', '#00D68F', '#FFB020', '#94A3B8'];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="soc-glass rounded px-3 py-2 text-xs border border-[var(--border-default)] shadow-2xl">
      {label && (
        <p className="font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)] pb-1 mb-1 border-b border-[var(--border-subtle)]">
          {label}
        </p>
      )}
      <div className="space-y-0.5">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4 text-[11px]">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: entry.color || entry.fill }} />
              {entry.name}
            </span>
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              {Number(entry.value).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewPage({ onOpenIOC, onNavigate, refreshKey }) {
  const { addToast } = useToast();
  const [days, setDays] = useState(14);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest(`/api/dashboard/summary?days=${days}`);
      setData(res);
    } catch (err) {
      setError(err.message);
      addToast(`Could not load dashboard stats: ${err.message}. Click Refresh to retry.`, 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [days, addToast]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, refreshKey]);

  const kpis = data?.kpis;
  const hasIOCs = (kpis?.unique_indicators || 0) > 0;
  const totalSeverityCount = (data?.severity_distribution || []).reduce((acc, x) => acc + x.count, 0) || 1;

  const kpiCards = kpis
    ? [
        {
          label: 'Total Feeds Connected',
          value: kpis.total_feeds_connected,
          icon: Rss,
          accent: '#00C8FF',
          sub: `${kpis.active_feeds} active • ${kpis.error_feeds} error`,
          delta: kpis.total_feeds_connected === 0 ? 'NO FEEDS' : kpis.error_feeds === 0 ? 'HEALTHY' : `${kpis.error_feeds} ERROR`,
          deltaColor: kpis.total_feeds_connected === 0 ? 'text-[#8493AA]' : kpis.error_feeds === 0 ? 'text-[#00D68F]' : 'text-[#FF4560]',
        },
        {
          label: 'Total IOCs Collected',
          value: kpis.total_iocs_collected,
          icon: Database,
          accent: '#4169FF',
          sub: 'All feed sightings',
          delta: `${kpis.recent_24h_count} in 24h`,
          deltaColor: 'text-[#00C8FF]',
        },
        {
          label: 'Unique Indicators',
          value: kpis.unique_indicators,
          icon: Fingerprint,
          accent: '#00D68F',
          sub: 'After deduplication',
          delta: kpis.recent_24h_delta >= 0 ? `+${kpis.recent_24h_delta} / 24h` : `${kpis.recent_24h_delta} / 24h`,
          deltaColor: 'text-[#00D68F]',
        },
        {
          label: 'High-Risk Indicators',
          value: kpis.high_risk_indicators,
          icon: ShieldAlert,
          accent: '#FF4560',
          sub: 'CRITICAL & HIGH tier',
          delta: `${kpis.high_priority_correlated} >= ${data.high_priority_min_sources} feeds`,
          deltaColor: 'text-[#FF4560]',
        },
        {
          label: 'Repeated Indicators',
          value: kpis.repeated_indicators,
          icon: GitMerge,
          accent: '#FFB020',
          sub: 'Found in >= 2 feeds',
          delta: `${Math.round((kpis.repeated_indicators / Math.max(kpis.unique_indicators, 1)) * 100)}% overlap`,
          deltaColor: 'text-[#FFB020]',
        },
        {
          label: 'Last Feed Update',
          valueText: kpis.last_feed_update ? formatRelativeTime(kpis.last_feed_update) : 'Never',
          icon: Clock,
          accent: '#00C8FF',
          sub: kpis.last_feed_update ? formatTimestamp(kpis.last_feed_update) : 'No sync yet',
          delta: 'RULE-BASED',
          deltaColor: 'text-[#8493AA]',
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[var(--border-subtle)]">
        <div>
          <p className="soc-eyebrow">Threat Intelligence Dashboard</p>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] mt-0.5">
            Overview
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Analytics time window"
            className="inline-flex rounded border border-[var(--border-default)] bg-[var(--bg-card)] p-0.5"
          >
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-2.5 py-1 rounded-xs text-[11px] font-mono-tabular font-medium transition-colors cursor-pointer ${
                  days === d
                    ? 'bg-[#00C8FF]/15 text-[#00C8FF]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadSummary}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-[var(--border-default)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 text-[var(--accent-primary)] ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded p-3 bg-[#FF4560]/10 border border-[#FF4560]/30 text-xs text-[#FF4560] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Could not load dashboard metrics ({error}). Check the backend connection and click Refresh.</span>
        </div>
      )}

      <section aria-label="Key Threat Intelligence Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {loading && !data
          ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
          : kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="soc-card rounded-md p-3.5 transition-colors hover:border-[var(--border-default)]"
                  style={{ borderTop: `2px solid ${card.accent}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="soc-eyebrow truncate">{card.label}</span>
                    <Icon className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-semibold font-mono-tabular text-[var(--text-primary)] tracking-tight">
                    {card.valueText ? card.valueText : <AnimatedCounter value={card.value} />}
                  </div>
                  <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-[var(--text-muted)] truncate">{card.sub}</span>
                    <span className={`font-mono-tabular font-semibold shrink-0 ${card.deltaColor}`}>
                      {card.delta}
                    </span>
                  </div>
                </div>
              );
            })}
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        <div className="soc-card rounded-md xl:col-span-8 flex flex-col">
          <div className="soc-panel-header px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="soc-eyebrow">Feed Collection</span>
              <h2 className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                IOC Collection Over Time ({days}-Day Window)
              </h2>
            </div>
            <div className="flex items-center gap-4 text-[10px] font-mono-tabular text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-[#00C8FF]" /> Sightings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-[#4169FF]" /> Unique IOCs
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-[#FF4560]" /> High-Risk
              </span>
            </div>
          </div>

          <div className="p-4 h-64 w-full">
            {!hasIOCs ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <p className="text-xs font-medium text-[var(--text-primary)]">No indicator data yet</p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Add or upload a threat feed to start tracking IOCs over time.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.collection_over_time || []} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradUpdated" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00C8FF" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#00C8FF" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="gradNew" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4169FF" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#4169FF" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="rgba(132,147,170,0.12)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={{ stroke: 'rgba(132,147,170,0.15)' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="updated_iocs" name="Total Sightings" stroke="#00C8FF" strokeWidth={1.75} fill="url(#gradUpdated)" />
                  <Area type="monotone" dataKey="new_iocs" name="New Unique IOCs" stroke="#4169FF" strokeWidth={1.75} fill="url(#gradNew)" />
                  <Area type="monotone" dataKey="high_risk" name="High-Risk IOCs" stroke="#FF4560" strokeWidth={1.5} fillOpacity={0} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="soc-card rounded-md xl:col-span-4 flex flex-col">
          <div className="soc-panel-header px-4 py-2.5 flex items-center justify-between">
            <div>
              <span className="soc-eyebrow">Risk Scoring</span>
              <h2 className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                Severity Distribution
              </h2>
            </div>
            <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">Rule-based</span>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            {!hasIOCs ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                <p className="text-xs font-medium text-[var(--text-primary)]">No severity data yet</p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  Indicators are scored automatically once ingested.
                </p>
              </div>
            ) : (
              <>
                <div className="h-36 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data?.severity_distribution || []}
                        dataKey="count"
                        nameKey="severity"
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={64}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {(data?.severity_distribution || []).map((entry) => (
                          <Cell key={entry.severity} fill={SEVERITY_COLORS[entry.severity] || '#8493AA'} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-1.5">
                  {(data?.severity_distribution || []).map((item) => {
                    const pct = Math.round((item.count / totalSeverityCount) * 100);
                    return (
                      <div key={item.severity} className="text-[11px]">
                        <div className="flex items-center justify-between mb-1">
                          <span className="flex items-center gap-2 font-mono-tabular text-[var(--text-secondary)]">
                            <span
                              className="h-2 w-2 rounded-xs"
                              style={{ backgroundColor: SEVERITY_COLORS[item.severity] }}
                            />
                            {item.severity}
                          </span>
                          <span className="font-mono-tabular text-[var(--text-primary)]">
                            {item.count} <span className="text-[var(--text-muted)]">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1 w-full bg-[var(--bg-secondary)] rounded-xs overflow-hidden">
                          <div
                            className="h-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: SEVERITY_COLORS[item.severity],
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <div className="soc-card rounded-md flex flex-col">
          <div className="soc-panel-header px-4 py-2.5">
            <span className="soc-eyebrow">Indicator Types</span>
            <h2 className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
              IOC Distribution by Type
            </h2>
          </div>
          <div className="p-4 h-52 w-full">
            {!hasIOCs ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                No IOC types to display yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.ioc_type_distribution || []} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="rgba(132,147,170,0.12)" vertical={false} />
                  <XAxis dataKey="type" tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="count" name="Indicators" radius={[2, 2, 0, 0]} maxBarSize={36}>
                    {(data?.ioc_type_distribution || []).map((entry, idx) => (
                      <Cell key={entry.type} fill={TYPE_COLORS[idx % TYPE_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="soc-card rounded-md flex flex-col">
          <div className="soc-panel-header px-4 py-2.5 flex items-center justify-between">
            <div>
              <span className="soc-eyebrow">Feed Overlap</span>
              <h2 className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                Cross-Feed Correlation
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('correlation')}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Graph <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          <div className="p-4 h-52 w-full">
            {!hasIOCs ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                No correlation overlap data yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.correlation_stats || []} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="rgba(132,147,170,0.12)" vertical={false} />
                  <XAxis dataKey="sources" tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="iocs" name="Correlated IOCs" radius={[2, 2, 0, 0]} maxBarSize={36}>
                    {(data?.correlation_stats || []).map((entry) => (
                      <Cell
                        key={entry.sources}
                        fill={
                          entry.source_count >= (data?.high_priority_min_sources || 5)
                            ? '#FF4560'
                            : entry.source_count >= 3
                            ? '#FFB020'
                            : '#00C8FF'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="soc-card rounded-md flex flex-col">
          <div className="soc-panel-header px-4 py-2.5 flex items-center justify-between">
            <div>
              <span className="soc-eyebrow">Feed Health</span>
              <h2 className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                Top Threat Sources ({data?.feed_health?.active || 0} Active / {data?.feed_health?.error || 0} Error)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('feeds')}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Feeds <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>

          {(data?.top_threat_sources || []).length === 0 ? (
            <div className="p-6 flex-1 flex flex-col items-center justify-center text-center">
              <p className="text-xs font-medium text-[var(--text-primary)]">No feeds connected yet</p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Add your first feed to start collecting IOCs.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('feeds')}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00C8FF] text-[#080D18] text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Feed
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-56">
              {data.top_threat_sources.slice(0, 6).map((src) => (
                <div
                  key={src.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[var(--text-secondary)]/[0.03]"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)] truncate">{src.name}</p>
                    <p className="text-[10px] font-mono-tabular text-[var(--text-muted)]">
                      {src.format} • {src.category}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {src.indicators}
                    </span>
                    <FeedStatusBadge status={src.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        <div className="soc-card rounded-md xl:col-span-8 overflow-hidden flex flex-col">
          <div className="soc-panel-header px-4 py-2.5 flex items-center justify-between">
            <div>
              <span className="soc-eyebrow">Recent Detections</span>
              <h2 className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                Recent IOC Discoveries
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('threat-dashboard')}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Threat Monitor <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>

          {(data?.recent_discoveries || []).length === 0 ? (
            <div className="p-8 flex flex-col items-center justify-center text-center">
              <p className="text-xs font-medium text-[var(--text-primary)]">No IOCs collected yet</p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Add a feed URL or upload a CSV, TXT, JSON, or STIX file to populate indicators.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('feeds')}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00C8FF] text-[#080D18] text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Feed
              </button>
            </div>
          ) : (
            <div className="table-region">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead className="bg-[var(--bg-table-head)] border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-4 py-2">Indicator</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Sources</th>
                    <th className="px-3 py-2">Risk</th>
                    <th className="px-3 py-2 text-right">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.recent_discoveries.slice(0, 7).map((ioc) => (
                    <tr
                      key={ioc.id}
                      onClick={() => onOpenIOC(ioc.id)}
                      className="hover:bg-[var(--accent-primary)]/[0.05] cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5 max-w-[230px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular font-medium text-[var(--text-primary)] truncate" title={ioc.value}>
                            {ioc.value}
                          </span>
                          <CopyIOCButton value={ioc.value} />
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <IOCTypeBadge type={ioc.ioc_type} />
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text-secondary)]">{ioc.threat_category}</td>
                      <td className="px-3 py-2.5 font-mono-tabular text-[var(--text-primary)]">
                        {ioc.source_count}
                      </td>
                      <td className="px-3 py-2.5">
                        <RiskScoreMeter score={ioc.risk_score} />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <SeverityBadge severity={ioc.severity} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="soc-card rounded-md xl:col-span-4 flex flex-col">
          <div className="soc-panel-header px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <div>
                <span className="soc-eyebrow">Activity</span>
                <h2 className="text-xs font-semibold text-[var(--text-primary)]">Recent Activity</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              All Logs <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          {(data?.recent_logs || []).length === 0 ? (
            <div className="p-6 flex-1 flex items-center justify-center text-xs text-[var(--text-secondary)]">
              No activity recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-[300px]">
              {data.recent_logs.slice(0, 6).map((log) => (
                <div key={log.id} className="px-4 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span
                      className={`text-[10px] font-mono-tabular font-semibold ${
                        log.status === 'ERROR'
                          ? 'text-[#FF4560]'
                          : log.status === 'WARNING'
                          ? 'text-[#FFB020]'
                          : 'text-[#00D68F]'
                      }`}
                    >
                      {log.event_type}
                    </span>
                    <span
                      title={formatFullTimestamp(log.timestamp)}
                      className="text-[10px] text-[var(--text-muted)] font-mono-tabular"
                    >
                      {formatRelativeTime(log.timestamp)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{log.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
