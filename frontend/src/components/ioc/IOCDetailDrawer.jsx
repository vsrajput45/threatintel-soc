import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  GitFork,
  Layers,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest, formatFullTimestamp } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { SlideDrawer } from '../ui/ModalDialog';
import {
  IOCTypeBadge,
  PriorityBadge,
  SeverityBadge,
  ValidationBadge,
} from '../ui/Badges';

export function IOCDetailDrawer({ iocId, open, onClose, onUpdated, onInspectInAnalysis }) {
  const { addToast } = useToast();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [falsePositive, setFalsePositive] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !iocId) return;
    let active = true;
    setLoading(true);
    apiRequest(`/api/iocs/${iocId}`)
      .then((data) => {
        if (!active) return;
        setDetail(data);
        setNotes(data.analyst_notes || '');
        setFalsePositive(Boolean(data.false_positive));
      })
      .catch((err) => {
        addToast(`Could not load indicator details: ${err.message}`, 'error', 'Load Error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, iocId, addToast]);

  const handleSave = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      const updated = await apiRequest(`/api/iocs/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          analyst_notes: notes,
          false_positive: falsePositive,
        }),
      });
      setDetail(updated);
      addToast('Notes saved and risk score updated.', 'success', 'Saved');
      onUpdated?.();
    } catch (err) {
      addToast(`Could not save changes: ${err.message}`, 'error', 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const copyValue = () => {
    if (!detail) return;
    navigator.clipboard?.writeText(detail.value);
    addToast('Copied indicator to clipboard.', 'info');
  };

  return (
    <SlideDrawer
      open={open}
      onClose={onClose}
      title={detail ? detail.value : 'Loading Indicator...'}
      subtitle={detail ? `${detail.ioc_type} • ${detail.threat_category} • Deterministic Rule Score: ${detail.risk_score}/100` : ''}
      headerExtra={
        detail && (
          <div className="flex flex-wrap items-center gap-2">
            <IOCTypeBadge type={detail.ioc_type} />
            <SeverityBadge severity={detail.severity} />
            <PriorityBadge priority={detail.priority_level} />
            <ValidationBadge status={detail.validation_status} />
          </div>
        )
      }
    >
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 rounded-xl bg-[var(--bg-card)]" />
          <div className="h-36 rounded-xl bg-[var(--bg-card)]" />
          <div className="h-28 rounded-xl bg-[var(--bg-card)]" />
        </div>
      ) : detail ? (
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyValue}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--accent-primary)]/50 text-[var(--text-primary)] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Copy IOC
            </button>
            {onInspectInAnalysis && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onInspectInAnalysis(detail.id);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00C8FF]/15 border border-[#00C8FF]/35 text-[#00C8FF] hover:bg-[#00C8FF]/25 cursor-pointer font-medium"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Open Full Analysis Workspace
              </button>
            )}
          </div>

          <div className="rounded-xl p-3.5 bg-[#FFB020]/10 border border-[#FFB020]/25 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-[#FFB020] shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Rule-Based Correlation ({detail.source_count} independent source{detail.source_count > 1 ? 's' : ''}):</strong>{' '}
              {detail.deterministic_rationale?.disclaimer}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="soc-card rounded-xl p-3">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">Risk Score</p>
              <p className="text-lg font-bold font-mono-tabular text-[var(--text-primary)] mt-1">
                {detail.risk_score} <span className="text-xs font-normal text-[var(--text-secondary)]">/ 100</span>
              </p>
            </div>
            <div className="soc-card rounded-xl p-3">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">Occurrences</p>
              <p className="text-lg font-bold font-mono-tabular text-[var(--text-primary)] mt-1">
                {detail.occurrence_count}
              </p>
            </div>
            <div className="soc-card rounded-xl p-3 col-span-2 sm:col-span-1">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">Duplicate Check</p>
              <p className="text-xs font-semibold text-[#00D68F] mt-1.5 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Deduplicated ({detail.source_count} feeds)
              </p>
            </div>
          </div>

          <div className="soc-card rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Timeline &amp; Validation Metadata
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div>
                <span className="text-[11px] text-[var(--text-muted)]">First Seen:</span>
                <p className="font-mono-tabular text-[var(--text-primary)]">{formatFullTimestamp(detail.first_seen)}</p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-muted)]">Last Seen:</span>
                <p className="font-mono-tabular text-[var(--text-primary)]">{formatFullTimestamp(detail.last_seen)}</p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-muted)]">Match Confidence:</span>
                <p className="text-[var(--text-primary)] font-medium">{detail.correlation_confidence}</p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-muted)]">Validation Rule:</span>
                <p className="text-[var(--text-primary)] font-mono-tabular">
                  {detail.metadata?.validation_reason || detail.validation_status}
                </p>
              </div>
            </div>
            {detail.tags?.length > 0 && (
              <div className="pt-2 flex flex-wrap gap-1.5">
                {detail.tags.map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded-md bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[11px] font-mono-tabular text-[var(--text-secondary)]"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="soc-card rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <Layers className="h-4 w-4 text-[var(--accent-primary)]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Source Attribution ({detail.sources?.length || 0})
              </h3>
            </div>
            <div className="space-y-2">
              {detail.sources?.map((src) => (
                <div
                  key={src.id}
                  className="p-3 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{src.feed_name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Category: <span className="text-[var(--text-primary)]">{src.threat_category}</span> • Raw Confidence:{' '}
                      <span className="font-mono-tabular">{src.raw_confidence}%</span>
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)] font-mono-tabular mt-0.5">
                      Last Seen: {formatFullTimestamp(src.last_seen_in_feed)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    {src.raw_severity && <SeverityBadge severity={src.raw_severity} />}
                    {src.reference_url && (
                      <a
                        href={src.reference_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline"
                      >
                        Source Ref
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {detail.associated_indicators?.length > 0 && (
            <div className="soc-card rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2.5">
                <GitFork className="h-4 w-4 text-[#4169FF]" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Associated Indicators (Shared Feed / Category)
                </h3>
              </div>
              <div className="space-y-1.5">
                {detail.associated_indicators.map((assoc) => (
                  <div
                    key={assoc.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]"
                  >
                    <span className="font-mono-tabular text-[var(--text-primary)] truncate">{assoc.value}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <IOCTypeBadge type={assoc.ioc_type} />
                      <SeverityBadge severity={assoc.severity} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="soc-card rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[var(--accent-primary)]" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Analyst Triage &amp; Notes
                </h3>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={falsePositive}
                  onChange={(e) => setFalsePositive(e.target.checked)}
                  className="rounded border-[var(--border-subtle)]"
                />
                Mark as False Positive
              </label>
            </div>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document triage evidence, firewall check, or escalation ticket reference..."
              className="w-full rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] p-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00C8FF] text-[#080D18] font-semibold text-xs hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Triage Update'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </SlideDrawer>
  );
}
