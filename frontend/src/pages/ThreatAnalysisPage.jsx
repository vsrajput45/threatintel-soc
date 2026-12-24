import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileSearch, Loader2, Save, ShieldAlert } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, formatFullTimestamp, formatRelativeTime } from '../lib/api';
import { useToast } from '../context/ToastContext';
import {
  CopyIOCButton,
  IOCTypeBadge,
  PriorityBadge,
  RiskScoreMeter,
  SeverityBadge,
  ValidationBadge,
} from '../components/ui/Badges';

export function ThreatAnalysisPage({ selectedIocId, onSelectIocId, refreshKey }) {
  const { addToast } = useToast();
  const [iocList, setIocList] = useState([]);
  const [activeId, setActiveId] = useState(selectedIocId || null);
  const [detail, setDetail] = useState(null);
  const [notes, setNotes] = useState('');
  const [falsePositive, setFalsePositive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (selectedIocId) setActiveId(selectedIocId);
  }, [selectedIocId]);

  const loadList = useCallback(async () => {
    try {
      const res = await apiRequest('/api/iocs?page=1&page_size=50&sort_by=risk_score&sort_dir=desc');
      const items = res.items || [];
      setIocList(items);
      if (!activeId && items.length > 0) {
        setActiveId(items[0].id);
      } else if (items.length === 0) {
        setLoading(false);
      }
    } catch (err) {
      setLoading(false);
      addToast(`Could not load indicators: ${err.message}.`, 'error', 'Load Error');
    }
  }, [activeId, addToast]);

  useEffect(() => {
    loadList();
  }, [loadList, refreshKey]);

  useEffect(() => {
    if (!activeId) return;
    setLoading(true);
    apiRequest(`/api/iocs/${activeId}`)
      .then((res) => {
        setDetail(res);
        setNotes(res.analyst_notes || '');
        setFalsePositive(Boolean(res.false_positive));
      })
      .catch((err) => addToast(`Could not load indicator: ${err.message}.`, 'error', 'Load Error'))
      .finally(() => setLoading(false));
  }, [activeId, addToast, refreshKey]);

  const handleSaveNotes = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      const updated = await apiRequest(`/api/iocs/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ analyst_notes: notes, false_positive: falsePositive }),
      });
      setDetail(updated);
      addToast('Analyst assessment saved.', 'success', 'Assessment Saved');
      loadList();
    } catch (err) {
      addToast(`Could not save notes: ${err.message}.`, 'error', 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const sourceChartData = (detail?.sources || []).map((s) => ({
    feed: s.feed_name.length > 16 ? `${s.feed_name.slice(0, 14)}..` : s.feed_name,
    confidence: s.raw_confidence,
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="soc-eyebrow">Analyst Investigation</span>
          <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">Threat Analysis</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Review indicator metadata, source history, occurrence frequency, and analyst notes.
          </p>
        </div>

        {iocList.length > 0 && (
          <select
            aria-label="Select indicator to analyze"
            value={activeId || ''}
            onChange={(e) => {
              const id = Number(e.target.value);
              setActiveId(id);
              onSelectIocId?.(id);
            }}
            className="h-9 px-3 rounded bg-[var(--bg-card)] border border-[var(--border-default)] text-xs font-mono-tabular text-[var(--text-primary)] max-w-xs"
          >
            {iocList.map((item) => (
              <option key={item.id} value={item.id}>
                [{item.severity}] {item.value}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="soc-card rounded-lg p-10 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[#00C8FF]" />
          Loading...
        </div>
      ) : !detail ? (
        <div className="soc-card rounded-lg p-10 text-center text-xs text-[var(--text-secondary)]">
          No indicators available yet. Add a feed or upload IOCs in Feed Management first.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 space-y-4">
            <section className="soc-card rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="soc-eyebrow">Active Indicator</span>
                  <div className="flex items-center gap-2 mt-1">
                    <h2 className="text-lg font-bold font-mono-tabular text-[var(--text-primary)] break-all">
                      {detail.value}
                    </h2>
                    <CopyIOCButton value={detail.value} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <IOCTypeBadge type={detail.ioc_type} />
                  <SeverityBadge severity={detail.severity} />
                  <PriorityBadge priority={detail.priority_level} />
                  <ValidationBadge status={detail.validation_status} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                  <span className="soc-eyebrow">Threat Category</span>
                  <p className="font-semibold text-sm mt-1">{detail.threat_category}</p>
                </div>
                <div className="p-3 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                  <span className="soc-eyebrow">Risk Score</span>
                  <div className="mt-1"><RiskScoreMeter score={detail.risk_score} /></div>
                </div>
                <div className="p-3 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                  <span className="soc-eyebrow">Occurrence Count</span>
                  <p className="font-mono-tabular font-bold text-base mt-0.5 text-[#00C8FF]">{detail.occurrence_count}</p>
                </div>
                <div className="p-3 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                  <span className="soc-eyebrow">Feed Sources</span>
                  <p className="font-mono-tabular font-bold text-base mt-0.5">{detail.source_count}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded bg-[var(--bg-secondary)]/60 border border-[var(--border-subtle)] flex justify-between">
                  <span className="text-[var(--text-secondary)]">First Seen</span>
                  <span title={formatFullTimestamp(detail.first_seen)} className="font-mono-tabular">
                    {formatRelativeTime(detail.first_seen)}
                  </span>
                </div>
                <div className="p-2.5 rounded bg-[var(--bg-secondary)]/60 border border-[var(--border-subtle)] flex justify-between">
                  <span className="text-[var(--text-secondary)]">Last Seen</span>
                  <span title={formatFullTimestamp(detail.last_seen)} className="font-mono-tabular">
                    {formatRelativeTime(detail.last_seen)}
                  </span>
                </div>
              </div>
            </section>

            <section className="soc-card rounded-lg overflow-hidden">
              <div className="soc-panel-header px-4 py-3 flex items-center gap-2">
                <FileSearch className="h-4 w-4 text-[#00C8FF]" />
                <div>
                  <span className="soc-eyebrow">Provenance &amp; Evidence</span>
                  <h3 className="text-sm font-semibold">Source History &amp; Feed Confidence</h3>
                </div>
              </div>

              <div className="p-4 space-y-4">
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sourceChartData} margin={{ top: 4, right: 12, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(132,147,170,0.08)" vertical={false} />
                      <XAxis dataKey="feed" tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0A1020',
                          border: '1px solid rgba(132,147,170,0.22)',
                          borderRadius: '6px',
                          fontSize: '11px',
                        }}
                      />
                      <Bar dataKey="confidence" name="Reported Confidence %" fill="#00C8FF" radius={[3, 3, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2">
                  {detail.sources?.map((src) => (
                    <div
                      key={src.id}
                      className="p-3 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{src.feed_name}</p>
                        <p className="text-[var(--text-secondary)] font-mono-tabular text-[11px]">
                          Reported Category: {src.raw_category || 'Unspecified'} · Seen{' '}
                          <span title={formatFullTimestamp(src.last_seen_in_feed)}>
                            {formatRelativeTime(src.last_seen_in_feed)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {src.raw_severity && <SeverityBadge severity={src.raw_severity} />}
                        {src.reference_url && (
                          <a
                            href={src.reference_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#00C8FF] hover:underline font-mono-tabular text-[11px]"
                          >
                            Reference <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <div className="xl:col-span-4 space-y-4">
            <section className="soc-card rounded-lg overflow-hidden">
              <div className="soc-panel-header px-4 py-3 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#FFB020]" />
                <div>
                  <span className="soc-eyebrow">Analyst Triage</span>
                  <h3 className="text-sm font-semibold">Notes &amp; Verification</h3>
                </div>
              </div>
              <div className="p-4 space-y-3">
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={falsePositive}
                    onChange={(e) => setFalsePositive(e.target.checked)}
                    className="rounded border-[var(--border-default)]"
                  />
                  Mark as False Positive (excludes from blocklists)
                </label>
                <textarea
                  rows={6}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Document evidence, ticket reference, or containment guidance..."
                  className="w-full p-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveNotes}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Saving...' : 'Save Assessment'}
                </button>
              </div>
            </section>

            <section className="soc-card rounded-lg overflow-hidden">
              <div className="soc-panel-header px-4 py-3">
                <span className="soc-eyebrow">Shared Infrastructure</span>
                <h3 className="text-sm font-semibold">Associated Indicators</h3>
              </div>
              <div className="p-3 space-y-1.5">
                {(detail.associated_indicators || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] p-2">No associated indicators detected.</p>
                ) : (
                  detail.associated_indicators.map((assoc) => (
                    <button
                      key={assoc.id}
                      type="button"
                      onClick={() => setActiveId(assoc.id)}
                      className="w-full text-left px-3 py-2 rounded bg-[var(--bg-secondary)] hover:bg-[var(--bg-card-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="font-mono-tabular text-[var(--text-primary)] truncate">
                        {assoc.value}
                      </span>
                      <SeverityBadge severity={assoc.severity} />
                    </button>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
