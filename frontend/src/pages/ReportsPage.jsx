import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, FileText, Loader2, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, downloadAuthenticatedFile, formatFullTimestamp, formatRelativeTime } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { CopyIOCButton, IOCTypeBadge, RiskScoreMeter, SeverityBadge } from '../components/ui/Badges';

export function ReportsPage({ onOpenIOC, refreshKey }) {
  const { addToast } = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const thirtyAgo = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(thirtyAgo);
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
      const res = await apiRequest(`/api/reports/summary?${params.toString()}`);
      setReport(res);
    } catch (err) {
      addToast(`Could not generate report: ${err.message}.`, 'error', 'Report Error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, addToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport, refreshKey]);

  const handleExport = async (fmt) => {
    try {
      const params = new URLSearchParams({ format: fmt, start_date: startDate, end_date: endDate });
      await downloadAuthenticatedFile(
        `/api/reports/export?${params.toString()}`,
        `threatintel_cti_report_${startDate}_to_${endDate}.${fmt}`
      );
      addToast(`Exported ${fmt.toUpperCase()} report.`, 'success', 'Export Complete');
    } catch (err) {
      addToast(`Could not export report: ${err.message}.`, 'error', 'Export Failed');
    }
  };

  const kpis = report?.kpis;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <span className="soc-eyebrow">SOC Reporting</span>
          <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">Reports &amp; Analytics</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Generate summary reports by date range and export CSV, JSON, or PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[var(--bg-card)] border border-[var(--border-default)] rounded px-2.5 h-9 text-xs">
            <Calendar className="h-3.5 w-3.5 text-[#00C8FF]" />
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-transparent text-xs font-mono-tabular focus:outline-none"
            />
            <span className="text-[var(--text-secondary)]">→</span>
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-transparent text-xs font-mono-tabular focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={loadReport}
            className="h-9 px-3 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer"
          >
            Generate Report
          </button>

          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="h-9 px-2.5 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[#00C8FF]/50 text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#00C8FF]" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('json')}
            className="h-9 px-2.5 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[#00C8FF]/50 text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#4169FF]" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="h-9 px-2.5 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[#00D68F]/50 text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-[#00D68F]" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-2.5 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {loading ? (
        <div className="soc-card rounded-lg p-10 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[#00C8FF]" />
          Loading...
        </div>
      ) : !report ? null : (
        <>
          <section className="soc-card rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <span className="soc-eyebrow">Summary Report</span>
                <h2 className="text-base font-bold text-[var(--text-primary)] mt-0.5">
                  ThreatIntel SOC Summary ({report.start_date} to {report.end_date})
                </h2>
              </div>
              <span
                title={formatFullTimestamp(report.generated_at)}
                className="text-[11px] font-mono-tabular text-[var(--text-secondary)]"
              >
                Generated {formatRelativeTime(report.generated_at)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                ['Feeds Processed', kpis.total_feeds_processed],
                ['IOCs Collected', kpis.total_indicators_collected],
                ['Unique IOCs', kpis.total_unique_iocs],
                ['High-Priority', kpis.high_priority_indicators],
                ['Correlated', kpis.cross_feed_correlated],
                ['Feed Failures', kpis.feed_processing_failures],
                ['Blocklists', kpis.generated_blocklists],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="p-3 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)]"
                >
                  <span className="soc-eyebrow">{label}</span>
                  <p className="text-lg font-bold font-mono-tabular text-[var(--text-primary)] mt-1">{val}</p>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="soc-card rounded-lg overflow-hidden">
              <div className="soc-panel-header px-4 py-3">
                <span className="soc-eyebrow">IOC Distribution</span>
                <h3 className="text-sm font-semibold">IOC Type Distribution</h3>
              </div>
              <div className="p-4 h-56 w-full">
                {(report.ioc_type_distribution || []).length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    No indicators recorded in this date range.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.ioc_type_distribution || []} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(132,147,170,0.08)" vertical={false} />
                      <XAxis dataKey="type" tick={{ fontSize: 10, fill: '#8493AA' }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: '#8493AA' }} allowDecimals={false} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0A1020',
                          border: '1px solid rgba(132,147,170,0.22)',
                          borderRadius: '6px',
                          fontSize: '11px',
                        }}
                      />
                      <Bar dataKey="count" name="Unique IOCs" fill="#00C8FF" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="soc-card rounded-lg overflow-hidden">
              <div className="soc-panel-header px-4 py-3">
                <span className="soc-eyebrow">Operations Audit</span>
                <h3 className="text-sm font-semibold">Feed Processing Failures &amp; Blocklists</h3>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div>
                  <p className="soc-eyebrow mb-1.5">Feed Failures ({report.feed_failures?.length || 0})</p>
                  {(report.feed_failures || []).length === 0 ? (
                    <p className="text-[#00D68F]">No feed processing failures reported.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {report.feed_failures.map((f) => (
                        <div key={f.id} className="p-2.5 rounded bg-[var(--bg-secondary)] border border-[#FF4560]/30">
                          <p className="font-semibold text-[var(--text-primary)]">{f.name}</p>
                          <p className="text-[#FF4560] text-[11px]">{f.error_message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="soc-eyebrow mb-1.5">
                    Generated Blocklists ({report.generated_blocklists?.length || 0})
                  </p>
                  {(report.generated_blocklists || []).length === 0 ? (
                    <p className="text-[var(--text-secondary)]">No blocklists generated yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {report.generated_blocklists.slice(0, 4).map((b) => (
                        <div
                          key={b.id}
                          className="p-2 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex justify-between"
                        >
                          <span className="font-medium text-[var(--text-primary)]">{b.name}</span>
                          <span className="font-mono-tabular text-[var(--text-secondary)]">
                            {b.format} · {b.item_count} IOCs
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>

          <section className="soc-card rounded-lg overflow-hidden">
            <div className="soc-panel-header px-4 py-3">
              <span className="soc-eyebrow">Priority Intelligence</span>
              <h3 className="text-sm font-semibold">
                High-Priority Indicators ({report.high_priority_iocs?.length || 0})
              </h3>
            </div>
            {(report.high_priority_iocs || []).length === 0 ? (
              <p className="p-8 text-center text-xs text-[var(--text-secondary)]">
                No high-priority indicators recorded in this date range.
              </p>
            ) : (
              <div className="table-region">
                <table className="w-full min-w-[680px] text-left text-xs border-collapse">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3.5 py-2.5">IOC Value</th>
                      <th className="px-3.5 py-2.5">Type</th>
                      <th className="px-3.5 py-2.5">Category</th>
                      <th className="px-3.5 py-2.5">Sources</th>
                      <th className="px-3.5 py-2.5">Risk Score</th>
                      <th className="px-3.5 py-2.5 text-right">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {report.high_priority_iocs.slice(0, 15).map((ioc) => (
                      <tr
                        key={ioc.id}
                        onClick={() => onOpenIOC?.(ioc.id)}
                        className="hover:bg-[var(--bg-card-elevated)]/65 cursor-pointer"
                      >
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-1.5 max-w-[260px]">
                            <span className="font-mono-tabular font-medium text-[var(--text-primary)] truncate" title={ioc.value}>
                              {ioc.value}
                            </span>
                            <CopyIOCButton value={ioc.value} />
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5"><IOCTypeBadge type={ioc.ioc_type} /></td>
                        <td className="px-3.5 py-2.5 text-[var(--text-secondary)]">{ioc.threat_category}</td>
                        <td className="px-3.5 py-2.5 font-mono-tabular text-[#00C8FF]">{ioc.source_count}</td>
                        <td className="px-3.5 py-2.5"><RiskScoreMeter score={ioc.risk_score} /></td>
                        <td className="px-3.5 py-2.5 text-right"><SeverityBadge severity={ioc.severity} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
