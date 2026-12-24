import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, GitMerge, Info, Loader2, Save, SlidersHorizontal } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { CopyIOCButton, IOCTypeBadge, PriorityBadge, RiskScoreMeter, SeverityBadge, ValidationBadge } from '../components/ui/Badges';

function RelationshipGraph({ graph, onOpenIOC }) {
  const [hoveredNode, setHoveredNode] = useState(null);

  if (!graph || !graph.ioc_nodes?.length) {
    return (
      <div className="h-72 flex items-center justify-center text-xs text-[var(--text-secondary)]">
        No multi-feed relationships found for the selected threshold.
      </div>
    );
  }

  const iocs = graph.ioc_nodes;
  const feeds = graph.feed_nodes;
  const cats = graph.category_nodes;
  const edges = graph.edges;

  const width = 940;
  const maxRows = Math.max(iocs.length, feeds.length, cats.length, 4);
  const height = Math.max(360, maxRows * 46 + 48);

  const posMap = {};
  const placeColumn = (items, x) => {
    const step = (height - 52) / Math.max(items.length, 1);
    items.forEach((item, idx) => {
      posMap[item.id] = { x, y: 30 + step * idx + step / 2 };
    });
  };

  placeColumn(iocs, 130);
  placeColumn(feeds, 470);
  placeColumn(cats, 805);

  const isEdgeHighlighted = (edge) => {
    if (!hoveredNode) return false;
    return edge.from === hoveredNode || edge.to === hoveredNode;
  };

  const isNodeConnected = (id) => {
    if (!hoveredNode) return true;
    if (hoveredNode === id) return true;
    return edges.some((e) => (e.from === hoveredNode && e.to === id) || (e.to === hoveredNode && e.from === id));
  };

  return (
    <div className="w-full overflow-x-auto bg-[#070B14] rounded-lg border border-[var(--border-subtle)] p-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[740px] h-auto select-none"
        role="img"
        aria-label="Relationship graph connecting IOCs to Feed Sources and Threat Categories"
      >
        <text x="130" y="18" textAnchor="middle" fill="#8493AA" fontSize="10" fontWeight="700" letterSpacing="1.2">
          CORRELATED IOCs
        </text>
        <text x="470" y="18" textAnchor="middle" fill="#8493AA" fontSize="10" fontWeight="700" letterSpacing="1.2">
          FEED SOURCES
        </text>
        <text x="805" y="18" textAnchor="middle" fill="#8493AA" fontSize="10" fontWeight="700" letterSpacing="1.2">
          THREAT CATEGORIES
        </text>

        {edges.map((edge, idx) => {
          const fromPos = posMap[edge.from];
          const toPos = posMap[edge.to];
          if (!fromPos || !toPos) return null;
          const midX = (fromPos.x + toPos.x) / 2;
          const active = isEdgeHighlighted(edge);
          const dimmed = hoveredNode && !active;
          const strokeColor = edge.kind === 'ioc_feed' ? '#00C8FF' : '#4169FF';
          return (
            <path
              key={`${edge.from}-${edge.to}-${idx}`}
              d={`M ${fromPos.x + 92} ${fromPos.y} C ${midX} ${fromPos.y}, ${midX} ${toPos.y}, ${toPos.x - 92} ${toPos.y}`}
              fill="none"
              stroke={strokeColor}
              strokeWidth={active ? 2 : 1.15}
              strokeOpacity={dimmed ? 0.1 : active ? 0.95 : 0.35}
            />
          );
        })}

        {iocs.map((node) => {
          const p = posMap[node.id];
          const connected = isNodeConnected(node.id);
          const color =
            node.severity === 'CRITICAL'
              ? '#FF4560'
              : node.severity === 'HIGH'
              ? '#FFB020'
              : node.severity === 'MEDIUM'
              ? '#00C8FF'
              : '#00D68F';
          const shortLabel = node.label.length > 20 ? `${node.label.slice(0, 17)}...` : node.label;
          return (
            <g
              key={node.id}
              transform={`translate(${p.x - 98}, ${p.y - 15})`}
              opacity={connected ? 1 : 0.25}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredNode(node.id)}
              onMouseLeave={() => setHoveredNode(null)}
              onClick={() => onOpenIOC(node.ioc_id)}
            >
              <rect
                width="196"
                height="30"
                rx="5"
                fill="#111B2D"
                stroke={color}
                strokeOpacity="0.65"
                strokeWidth="1"
              />
              <circle cx="13" cy="15" r="3.5" fill={color} />
              <text x="23" y="19" fill="#EAF2FF" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                {shortLabel}
              </text>
              <text x="186" y="19" textAnchor="end" fill="#00C8FF" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {node.source_count}x
              </text>
            </g>
          );
        })}

        {feeds.map((node) => {
          const p = posMap[node.id];
          const connected = isNodeConnected(node.id);
          const shortLabel = node.label.length > 23 ? `${node.label.slice(0, 21)}...` : node.label;
          return (
            <g
              key={node.id}
              transform={`translate(${p.x - 95}, ${p.y - 14})`}
              opacity={connected ? 1 : 0.25}
              onMouseEnter={() => setHoveredNode(node.id)}
              onMouseLeave={() => setHoveredNode(null)}
            >
              <rect width="190" height="28" rx="5" fill="#0D1423" stroke="rgba(0,200,255,0.35)" strokeWidth="1" />
              <text x="95" y="18" textAnchor="middle" fill="#EAF2FF" fontSize="10.5">
                {shortLabel}
              </text>
            </g>
          );
        })}

        {cats.map((node) => {
          const p = posMap[node.id];
          const connected = isNodeConnected(node.id);
          return (
            <g
              key={node.id}
              transform={`translate(${p.x - 86}, ${p.y - 14})`}
              opacity={connected ? 1 : 0.25}
              onMouseEnter={() => setHoveredNode(node.id)}
              onMouseLeave={() => setHoveredNode(null)}
            >
              <rect width="172" height="28" rx="5" fill="#131F38" stroke="rgba(65,105,255,0.5)" strokeWidth="1" />
              <text x="86" y="18" textAnchor="middle" fill="#EAF2FF" fontSize="10.5" fontWeight="600">
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function CorrelationPage({ onOpenIOC, onDataChanged, refreshKey }) {
  const { addToast } = useToast();
  const [minSourcesFilter, setMinSourcesFilter] = useState(2);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [thresholds, setThresholds] = useState({
    high_priority_min_sources: 5,
    elevated_priority_min_sources: 3,
    critical_score_threshold: 82,
    high_score_threshold: 62,
    medium_score_threshold: 38,
  });
  const [ruleError, setRuleError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCorrelation = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/correlation?min_sources=${minSourcesFilter}`);
      setData(res);
      if (res.thresholds) {
        setThresholds(res.thresholds);
      }
    } catch (err) {
      addToast(`Could not load correlation data: ${err.message}.`, 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [minSourcesFilter, addToast]);

  useEffect(() => {
    loadCorrelation();
  }, [loadCorrelation, refreshKey]);

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    setRuleError('');
    setSaving(true);
    try {
      const res = await apiRequest('/api/correlation/thresholds', {
        method: 'PUT',
        body: JSON.stringify(thresholds),
      });
      setData(res);
      addToast('Rules saved. IOC scores recalculated.', 'success', 'Saved');
      onDataChanged?.();
    } catch (err) {
      setRuleError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="soc-eyebrow">Rule-Based Correlation</span>
          <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">IOC Correlation</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Identify indicators appearing across multiple feeds and adjust rule thresholds.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded border border-[var(--border-default)] bg-[var(--bg-card)] p-0.5 text-xs">
            {[2, 3, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMinSourcesFilter(n)}
                className={`px-2.5 py-1 rounded font-mono-tabular cursor-pointer ${
                  minSourcesFilter === n ? 'bg-[#00C8FF] text-[#080D18] font-semibold' : 'text-[var(--text-secondary)]'
                }`}
              >
                &gt;= {n} Feeds
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="soc-card rounded-lg px-4 py-3 border-[#FFB020]/30 bg-[#FFB020]/5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="h-4 w-4 text-[#FFB020] shrink-0 mt-0.5" />
        <p>
          <strong className="text-[#EAF2FF]">Analyst Note:</strong>{' '}
          {data?.summary?.rule_note ||
            'Source count raises triage priority under configured rules, but does not prove maliciousness on its own. Always verify validation status and source attribution.'}
        </p>
      </div>

      <section className="soc-card rounded-lg overflow-hidden">
        <div className="soc-panel-header px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-[#00C8FF]" />
            <div>
              <span className="soc-eyebrow">Relationship Graph</span>
              <h2 className="text-sm font-semibold">IOC → Feed Sources → Threat Categories</h2>
            </div>
          </div>
          <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
            Hover node to trace · Click IOC to inspect
          </span>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="h-72 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[#00C8FF]" />
              Loading...
            </div>
          ) : (
            <RelationshipGraph graph={data?.graph} onOpenIOC={onOpenIOC} />
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={handleSaveThresholds} className="soc-card rounded-lg lg:col-span-5 flex flex-col">
          <div className="soc-panel-header px-4 py-3 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#4169FF]" />
            <div>
              <span className="soc-eyebrow">Rule Configuration</span>
              <h2 className="text-sm font-semibold">Correlation Thresholds</h2>
            </div>
          </div>

          <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="soc-eyebrow block mb-1">High Priority Min Feeds</label>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={thresholds.high_priority_min_sources}
                  onChange={(e) =>
                    setThresholds({ ...thresholds, high_priority_min_sources: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="soc-eyebrow block mb-1">Elevated Min Feeds</label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={thresholds.elevated_priority_min_sources}
                  onChange={(e) =>
                    setThresholds({ ...thresholds, elevated_priority_min_sources: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="soc-eyebrow block mb-1">Critical Score &gt;=</label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={thresholds.critical_score_threshold}
                  onChange={(e) =>
                    setThresholds({ ...thresholds, critical_score_threshold: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="soc-eyebrow block mb-1">High Score &gt;=</label>
                <input
                  type="number"
                  min={30}
                  max={95}
                  value={thresholds.high_score_threshold}
                  onChange={(e) =>
                    setThresholds({ ...thresholds, high_score_threshold: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular"
                />
              </div>
            </div>

            {ruleError && (
              <p className="text-xs text-[#FF4560] flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                {ruleError}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Updating...' : 'Save Thresholds & Re-score IOCs'}
            </button>
          </div>
        </form>

        <section className="soc-card rounded-lg lg:col-span-7 flex flex-col">
          <div className="soc-panel-header px-4 py-3">
            <span className="soc-eyebrow">Feed Overlap</span>
            <h2 className="text-sm font-semibold">Source-Wise Occurrence Statistics</h2>
          </div>
          <div className="p-4 h-60 w-full">
            {(data?.source_statistics || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                No feed statistics available yet. Connect or upload feeds to view overlap.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.source_statistics || []} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(132,147,170,0.08)" vertical={false} />
                  <XAxis
                    dataKey="feed_name"
                    tick={{ fontSize: 10, fill: '#8493AA' }}
                    tickFormatter={(v) => (v.length > 13 ? `${v.slice(0, 11)}..` : v)}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis tick={{ fontSize: 10, fill: '#8493AA' }} allowDecimals={false} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A1020',
                      border: '1px solid rgba(132,147,170,0.22)',
                      borderRadius: '6px',
                      fontSize: '11px',
                    }}
                  />
                  <Bar dataKey="total_indicators" name="Total IOCs" fill="#4169FF" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="shared_indicators" name="Shared (>=2 Feeds)" fill="#00C8FF" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="high_priority_overlap" name="High Priority" fill="#FF4560" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="soc-card rounded-lg overflow-hidden">
        <div className="soc-panel-header px-4 py-3 flex items-center justify-between">
          <div>
            <span className="soc-eyebrow">Repeated IOC Ranking</span>
            <h2 className="text-sm font-semibold">
              Multi-Feed Indicators ({data?.ranked_iocs?.length || 0})
            </h2>
          </div>
        </div>
        {(data?.ranked_iocs || []).length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
            No correlated IOCs yet. Indicators appearing in {minSourcesFilter} or more feeds will appear here.
          </div>
        ) : (
          <div className="table-region">
            <table className="w-full min-w-[760px] text-left text-xs border-collapse">
              <thead className="bg-[var(--bg-table-head)] border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3.5 py-2.5">Rank</th>
                  <th className="px-3.5 py-2.5">IOC Value</th>
                  <th className="px-3.5 py-2.5">Type</th>
                  <th className="px-3.5 py-2.5">Independent Feeds</th>
                  <th className="px-3.5 py-2.5">Validation</th>
                  <th className="px-3.5 py-2.5">Priority</th>
                  <th className="px-3.5 py-2.5">Risk Score</th>
                  <th className="px-3.5 py-2.5 text-right">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.ranked_iocs.map((ioc, index) => (
                  <tr
                    key={ioc.id}
                    onClick={() => onOpenIOC(ioc.id)}
                    className="hover:bg-[var(--bg-card-elevated)]/65 cursor-pointer"
                  >
                    <td className="px-3.5 py-2.5 font-mono-tabular text-[var(--text-secondary)]">#{index + 1}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 max-w-[260px]">
                        <span className="font-mono-tabular font-medium text-[var(--text-primary)] truncate" title={ioc.value}>
                          {ioc.value}
                        </span>
                        <CopyIOCButton value={ioc.value} />
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5"><IOCTypeBadge type={ioc.ioc_type} /></td>
                    <td className="px-3.5 py-2.5 font-mono-tabular text-[#00C8FF] font-semibold">{ioc.source_count}</td>
                    <td className="px-3.5 py-2.5"><ValidationBadge status={ioc.validation_status} /></td>
                    <td className="px-3.5 py-2.5"><PriorityBadge priority={ioc.priority_level} /></td>
                    <td className="px-3.5 py-2.5"><RiskScoreMeter score={ioc.risk_score} /></td>
                    <td className="px-3.5 py-2.5 text-right"><SeverityBadge severity={ioc.severity} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
