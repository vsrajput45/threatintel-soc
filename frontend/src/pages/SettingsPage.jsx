import React, { useEffect, useState } from 'react';
import { Loader2, Moon, Save, Settings as SettingsIcon, Sun } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

export function SettingsPage({ onDataChanged }) {
  const { theme, setTheme } = useTheme();
  const { addToast } = useToast();
  const [form, setForm] = useState({
    org_name: 'ThreatIntel SOC',
    high_priority_min_sources: 5,
    elevated_priority_min_sources: 3,
    critical_score_threshold: 82,
    high_score_threshold: 62,
    medium_score_threshold: 38,
    auto_exclude_whitelisted: true,
    allow_private_ips: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    apiRequest('/api/settings')
      .then((res) => setForm((prev) => ({ ...prev, ...res })))
      .catch((err) => addToast(`Could not load settings: ${err.message}.`, 'error', 'Load Error'))
      .finally(() => setLoading(false));
  }, [addToast]);

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    try {
      const updated = await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setForm((prev) => ({ ...prev, ...updated }));
      addToast('Settings saved and risk scores recalculated.', 'success', 'Settings Saved');
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <span className="soc-eyebrow">System Configuration</span>
        <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">Settings</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Configure scoring thresholds, validation policies, and display theme.
        </p>
      </div>

      <section className="soc-card rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="soc-eyebrow">Appearance</span>
          <h2 className="text-sm font-semibold mt-0.5">Console Theme Mode</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Dark SOC palette is active by default.
          </p>
        </div>
        <div className="inline-flex rounded border border-[var(--border-default)] bg-[var(--bg-secondary)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer ${
              theme === 'dark' ? 'bg-[#00C8FF] text-[#080D18] font-semibold' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer ${
              theme === 'light' ? 'bg-[#00C8FF] text-[#080D18] font-semibold' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Light
          </button>
        </div>
      </section>

      <form onSubmit={handleSave} className="soc-card rounded-lg overflow-hidden">
        <div className="soc-panel-header px-4 py-3 flex items-center gap-2">
          <SettingsIcon className="h-4 w-4 text-[#00C8FF]" />
          <div>
            <span className="soc-eyebrow">Scoring &amp; Validation</span>
            <h2 className="text-sm font-semibold">Rule Engine Parameters</h2>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[#00C8FF]" />
              Loading...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="soc-eyebrow block mb-1.5">SOC Workspace Name</label>
                  <input
                    type="text"
                    value={form.org_name}
                    onChange={(e) => setForm({ ...form, org_name: e.target.value })}
                    className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs"
                  />
                </div>
                <div>
                  <label className="soc-eyebrow block mb-1.5">High-Priority Min Independent Feeds</label>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={form.high_priority_min_sources}
                    onChange={(e) => setForm({ ...form, high_priority_min_sources: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="soc-eyebrow block mb-1.5">Critical Risk Score Threshold</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={form.critical_score_threshold}
                    onChange={(e) => setForm({ ...form, critical_score_threshold: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="soc-eyebrow block mb-1.5">High Risk Score Threshold</label>
                  <input
                    type="number"
                    min={30}
                    max={95}
                    value={form.high_score_threshold}
                    onChange={(e) => setForm({ ...form, high_score_threshold: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.auto_exclude_whitelisted)}
                    onChange={(e) => setForm({ ...form, auto_exclude_whitelisted: e.target.checked })}
                  />
                  Automatically exclude allowlisted resolvers and domains from blocklist generation
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.allow_private_ips)}
                    onChange={(e) => setForm({ ...form, allow_private_ips: e.target.checked })}
                  />
                  Allow RFC1918 private IPs in blocklist previews (not recommended for perimeter firewalls)
                </label>
              </div>

              {errorMsg && <p className="text-xs text-[#FF4560]">{errorMsg}</p>}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
