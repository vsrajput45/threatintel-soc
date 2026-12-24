import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, FileCode2, Loader2, ShieldBan, Trash2 } from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile, formatFullTimestamp, formatRelativeTime } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { CopyIOCButton, IOCTypeBadge, SeverityBadge } from '../components/ui/Badges';

const IOC_TYPE_GROUPS = [
  { label: 'IP Blocklist (IPv4 / IPv6)', types: ['IPv4', 'IPv6'] },
  { label: 'Domain Blocklist', types: ['Domain'] },
  { label: 'URL Blocklist', types: ['URL'] },
  { label: 'File Hash Blocklist (MD5 / SHA1 / SHA256)', types: ['MD5', 'SHA1', 'SHA256'] },
];

export function BlocklistGeneratorPage({ refreshKey }) {
  const { addToast } = useToast();
  const [name, setName] = useState('Perimeter Blocklist');
  const [selectedTypes, setSelectedTypes] = useState(['IPv4', 'IPv6']);
  const [selectedSeverities, setSelectedSeverities] = useState(['CRITICAL', 'HIGH']);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedFeeds, setSelectedFeeds] = useState([]);
  const [format, setFormat] = useState('TXT');
  const [excludedIds, setExcludedIds] = useState([]);

  const [availableFeeds, setAvailableFeeds] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const [previewItems, setPreviewItems] = useState([]);
  const [previewText, setPreviewText] = useState('');
  const [history, setHistory] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [formError, setFormError] = useState('');

  const loadMetadata = useCallback(async () => {
    try {
      const [iocsRes, blRes] = await Promise.all([
        apiRequest('/api/iocs?page=1&page_size=1'),
        apiRequest('/api/blocklists'),
      ]);
      setAvailableFeeds(iocsRes.filters?.sources || []);
      setAvailableCategories(iocsRes.filters?.categories || []);
      setHistory(blRes.items || []);
    } catch (err) {
      addToast(`Could not load blocklist options: ${err.message}.`, 'error', 'Load Error');
    }
  }, [addToast]);

  const runPreview = useCallback(async () => {
    setLoadingPreview(true);
    try {
      const res = await apiRequest('/api/blocklists/preview', {
        method: 'POST',
        body: JSON.stringify({
          ioc_types: selectedTypes,
          categories: selectedCategories,
          severities: selectedSeverities,
          feed_names: selectedFeeds,
          exclude_false_positives: true,
          exclude_invalid: true,
          excluded_ioc_ids: excludedIds,
        }),
      });
      setPreviewItems(res.items || []);
      setPreviewText(res.preview_txt || '');
    } catch (err) {
      addToast(`Could not update blocklist preview: ${err.message}.`, 'error', 'Preview Error');
    } finally {
      setLoadingPreview(false);
    }
  }, [selectedTypes, selectedCategories, selectedSeverities, selectedFeeds, excludedIds, addToast]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata, refreshKey]);

  useEffect(() => {
    runPreview();
  }, [runPreview]);

  const toggleGroup = (types) => {
    const allPresent = types.every((t) => selectedTypes.includes(t));
    if (allPresent) {
      setSelectedTypes((prev) => prev.filter((t) => !types.includes(t)));
    } else {
      setSelectedTypes((prev) => Array.from(new Set([...prev, ...types])));
    }
  };

  const toggleItem = (list, setter, value) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const handleGenerateAndDownload = async () => {
    if (!name.trim()) {
      setFormError('Blocklist name is required.');
      return;
    }
    if (previewItems.length === 0) {
      setFormError('Select filters that match at least one valid indicator.');
      return;
    }
    setFormError('');
    setGenerating(true);
    try {
      const res = await apiRequest('/api/blocklists/generate', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          ioc_types: selectedTypes,
          categories: selectedCategories,
          severities: selectedSeverities,
          feed_names: selectedFeeds,
          exclude_false_positives: true,
          exclude_invalid: true,
          excluded_ioc_ids: excludedIds,
          format,
        }),
      });
      addToast(`Generated blocklist (${res.record.item_count} IOCs).`, 'success', 'Blocklist Ready');
      const ext = format.toLowerCase();
      await downloadAuthenticatedFile(
        `/api/blocklists/${res.record.id}/download?format=${ext}`,
        `${name.trim().toLowerCase().replace(/\s+/g, '_')}.${ext}`
      );
      loadMetadata();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <span className="soc-eyebrow">Response &amp; Enforcement</span>
        <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">Blocklist Generator</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Filter validated indicators and export TXT, CSV, or JSON blocklists.
        </p>
      </div>

      <div className="soc-card rounded-lg px-4 py-3 border-[#FFB020]/40 bg-[#FFB020]/10 flex items-start gap-2.5 text-xs">
        <AlertTriangle className="h-4 w-4 text-[#FFB020] shrink-0 mt-0.5" />
        <p className="text-[var(--text-primary)]">
          <strong>Review Notice:</strong> Blocklists must be reviewed by a SOC analyst before deployment into production firewalls, proxies, DNS sinkholes, or EDR solutions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="soc-card rounded-lg lg:col-span-5 overflow-hidden">
          <div className="soc-panel-header px-4 py-3 flex items-center gap-2">
            <ShieldBan className="h-4 w-4 text-[#00C8FF]" />
            <div>
              <span className="soc-eyebrow">Policy Scope</span>
              <h2 className="text-sm font-semibold">Blocklist Criteria</h2>
            </div>
          </div>

          <div className="p-4 space-y-4">
            <div>
              <label className="soc-eyebrow block mb-1.5">Blocklist Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
              />
            </div>

            <div>
              <p className="soc-eyebrow mb-1.5">IOC Blocklist Types</p>
              <div className="space-y-1.5">
                {IOC_TYPE_GROUPS.map((grp) => {
                  const checked = grp.types.every((t) => selectedTypes.includes(t));
                  return (
                    <label
                      key={grp.label}
                      className="flex items-center gap-2 p-2 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleGroup(grp.types)}
                      />
                      <span>{grp.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="soc-eyebrow mb-1.5">Severity Levels</p>
              <div className="flex flex-wrap gap-1.5">
                {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((sev) => {
                  const active = selectedSeverities.includes(sev);
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => toggleItem(selectedSeverities, setSelectedSeverities, sev)}
                      className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#00C8FF]/15 border-[#00C8FF]/50 text-[#00C8FF]'
                          : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {sev}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="soc-eyebrow mb-1.5">Threat Categories (Optional)</p>
              {availableCategories.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">No categories available yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {availableCategories.map((cat) => {
                    const active = selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleItem(selectedCategories, setSelectedCategories, cat)}
                        className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                          active
                            ? 'bg-[#4169FF]/20 border-[#4169FF]/60 text-[#EAF2FF]'
                            : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <p className="soc-eyebrow mb-1.5">Feed Sources (Optional)</p>
              <select
                multiple
                value={selectedFeeds}
                onChange={(e) =>
                  setSelectedFeeds(Array.from(e.target.selectedOptions, (opt) => opt.value))
                }
                className="w-full h-24 p-2 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
              >
                {availableFeeds.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>

            {formError && <p className="text-xs text-[#FF4560]">{formError}</p>}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="soc-eyebrow block mb-1">Export Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="w-full h-9 px-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs"
                >
                  <option value="TXT">TXT (Line Delimited)</option>
                  <option value="CSV">CSV (With Metadata)</option>
                  <option value="JSON">JSON (Structured)</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={generating || previewItems.length === 0}
                  onClick={handleGenerateAndDownload}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {generating ? 'Exporting...' : `Export (${previewItems.length})`}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="soc-card rounded-lg lg:col-span-7 overflow-hidden flex flex-col">
          <div className="soc-panel-header px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-[#00D68F]" />
              <div>
                <span className="soc-eyebrow">Validation &amp; False-Positive Removal</span>
                <h2 className="text-sm font-semibold">
                  Blocklist Preview ({previewItems.length} valid indicators)
                </h2>
              </div>
            </div>
            {excludedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setExcludedIds([])}
                className="text-[11px] font-mono-tabular text-[#00C8FF] hover:underline cursor-pointer"
              >
                Restore {excludedIds.length} excluded
              </button>
            )}
          </div>

          <div className="p-4 space-y-4 flex-1 flex flex-col">
            <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
              {loadingPreview ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#00C8FF]" />
                  Loading...
                </div>
              ) : previewItems.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                  No valid indicators match the selected filters.
                </p>
              ) : (
                previewItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <IOCTypeBadge type={item.ioc_type} />
                      <span className="font-mono-tabular text-[var(--text-primary)] truncate">
                        {item.value}
                      </span>
                      <CopyIOCButton value={item.value} />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <SeverityBadge severity={item.severity} />
                      <button
                        type="button"
                        onClick={() => setExcludedIds((prev) => [...prev, item.id])}
                        title="Exclude false positive from this export"
                        className="p-1 rounded text-[var(--text-secondary)] hover:text-[#FF4560] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div>
              <span className="soc-eyebrow block mb-1.5">Plaintext Output Preview</span>
              <pre className="p-3 rounded bg-[#070B14] border border-[var(--border-subtle)] text-[11px] font-mono-tabular text-[#8493AA] max-h-48 overflow-auto">
                {previewText}
              </pre>
            </div>
          </div>
        </section>
      </div>

      <section className="soc-card rounded-lg overflow-hidden">
        <div className="soc-panel-header px-4 py-3">
          <span className="soc-eyebrow">Generated Exports</span>
          <h2 className="text-sm font-semibold">Recent Blocklists</h2>
        </div>
        <div className="p-3 space-y-2">
          {history.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] p-2">No blocklists generated yet.</p>
          ) : (
            history.map((bl) => (
              <div
                key={bl.id}
                className="px-3 py-2.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">{bl.name}</span>
                  <span className="ml-3 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    {bl.format} · {bl.item_count} IOCs ·{' '}
                    <span title={formatFullTimestamp(bl.created_at)}>{formatRelativeTime(bl.created_at)}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedFile(
                      `/api/blocklists/${bl.id}/download?format=${bl.format.toLowerCase()}`,
                      `${bl.name.toLowerCase().replace(/\s+/g, '_')}.${bl.format.toLowerCase()}`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[#00C8FF] hover:underline font-mono-tabular text-[11px] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  Download {bl.format}
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
