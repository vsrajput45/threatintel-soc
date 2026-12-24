import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Plus, RefreshCw, Rss, Trash2, Upload } from 'lucide-react';
import { apiRequest, formatRelativeTime, formatTimestamp } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { FeedStatusBadge } from '../components/ui/Badges';
import { ModalDialog } from '../components/ui/ModalDialog';
import { SortableTable } from '../components/ui/SortableTable';

export function FeedManagementPage({ onDataChanged }) {
  const { addToast } = useToast();
  const [feeds, setFeeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncingIds, setSyncingIds] = useState({});
  const [syncingAll, setSyncingAll] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const [newFeed, setNewFeed] = useState({
    name: '',
    url: '',
    format: 'CSV',
    category: 'Malware',
    raw_content: '',
  });
  const [addError, setAddError] = useState('');
  const [submittingUrl, setSubmittingUrl] = useState(false);

  const [uploadForm, setUploadForm] = useState({
    name: '',
    format: 'CSV',
    category: 'Malware',
    file: null,
  });
  const [uploadError, setUploadError] = useState('');
  const [submittingFile, setSubmittingFile] = useState(false);

  const loadFeeds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/feeds');
      setFeeds(res.items || []);
    } catch (err) {
      addToast(`Could not load feeds: ${err.message}. Try refreshing the page.`, 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadFeeds();
  }, [loadFeeds]);

  const handleSyncSingle = async (feed) => {
    setSyncingIds((prev) => ({ ...prev, [feed.id]: true }));
    try {
      const res = await apiRequest(`/api/feeds/${feed.id}/sync`, { method: 'POST' });
      if (res.sync_result?.status === 'ERROR') {
        addToast(
          `Sync failed for ${feed.name}: ${res.sync_result.error || 'Check feed URL or file format.'}`,
          'warning',
          feed.name
        );
      } else {
        addToast(`Synced '${feed.name}' (${res.feed.indicator_count} indicators).`, 'success', 'Feed Synced');
      }
      await loadFeeds();
      onDataChanged?.();
    } catch (err) {
      addToast(`Could not sync feed: ${err.message}. Check the feed source and try again.`, 'error', 'Sync Failed');
    } finally {
      setSyncingIds((prev) => ({ ...prev, [feed.id]: false }));
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await apiRequest('/api/feeds/sync-all', { method: 'POST' });
      const errors = (res.results || []).filter((r) => r.status === 'ERROR').length;
      addToast(
        `Synced ${res.synced_count} feed(s)${errors ? ` (${errors} failed)` : ''}.`,
        errors ? 'warning' : 'success',
        'Sync Complete'
      );
      await loadFeeds();
      onDataChanged?.();
    } catch (err) {
      addToast(`Could not sync feeds: ${err.message}. Try syncing individual feeds.`, 'error', 'Sync Failed');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleDelete = async (feed) => {
    try {
      await apiRequest(`/api/feeds/${feed.id}`, { method: 'DELETE' });
      addToast(`Removed '${feed.name}' and updated IOC source counts.`, 'info', 'Feed Deleted');
      await loadFeeds();
      onDataChanged?.();
    } catch (err) {
      addToast(`Could not delete feed: ${err.message}.`, 'error', 'Delete Failed');
    }
  };

  const handleAddFeedSubmit = async (e) => {
    e.preventDefault();
    if (!newFeed.name.trim() || !newFeed.url.trim()) {
      setAddError('Feed name and URL are required.');
      return;
    }
    setAddError('');
    setSubmittingUrl(true);
    try {
      await apiRequest('/api/feeds', {
        method: 'POST',
        body: JSON.stringify(newFeed),
      });
      addToast(`Added feed '${newFeed.name}'.`, 'success', 'Feed Added');
      setAddModalOpen(false);
      setNewFeed({ name: '', url: '', format: 'CSV', category: 'Malware', raw_content: '' });
      await loadFeeds();
      onDataChanged?.();
    } catch (err) {
      setAddError(err.message);
    } finally {
      setSubmittingUrl(false);
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadForm.name.trim() || !uploadForm.file) {
      setUploadError('Enter a feed name and choose a CSV, TXT, JSON, or STIX file.');
      return;
    }
    setUploadError('');
    setSubmittingFile(true);
    try {
      const formData = new FormData();
      formData.append('name', uploadForm.name.trim());
      formData.append('format', uploadForm.format);
      formData.append('category', uploadForm.category);
      formData.append('file', uploadForm.file);

      const res = await apiRequest('/api/feeds/upload', {
        method: 'POST',
        body: formData,
      });
      addToast(
        `Imported ${res.ingestion?.created || 0} new and ${res.ingestion?.updated || 0} existing IOCs (${res.ingestion?.rejected || 0} skipped).`,
        'success',
        'File Imported'
      );
      setUploadModalOpen(false);
      setUploadForm({ name: '', format: 'CSV', category: 'Malware', file: null });
      await loadFeeds();
      onDataChanged?.();
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setSubmittingFile(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Feed Source',
      render: (row) => (
        <div className="max-w-[280px]">
          <p className="font-semibold text-[var(--text-primary)] truncate">{row.name}</p>
          <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)] truncate" title={row.url}>
            {row.url}
          </p>
        </div>
      ),
    },
    {
      key: 'format',
      label: 'Format',
      render: (row) => (
        <span className="px-2 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[10px] font-mono-tabular">
          {row.format}
        </span>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      render: (row) => <span className="text-[var(--text-primary)]">{row.category}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <div>
          <FeedStatusBadge status={syncingIds[row.id] ? 'SYNCING' : row.status} />
          {row.error_message && (
            <p className="text-[10px] text-[#FF4560] mt-1 truncate max-w-[200px]" title={row.error_message}>
              {row.error_message}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'last_sync',
      label: 'Last Sync',
      render: (row) => (
        <div>
          <p className="font-mono-tabular text-[11px] text-[var(--text-primary)]">{formatRelativeTime(row.last_sync)}</p>
          <p className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">{formatTimestamp(row.last_sync)}</p>
        </div>
      ),
    },
    {
      key: 'indicator_count',
      label: 'Extracted IOCs',
      align: 'right',
      render: (row) => (
        <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
          {row.indicator_count.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            disabled={Boolean(syncingIds[row.id])}
            onClick={() => handleSyncSingle(row)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-default)] hover:border-[#00C8FF]/50 text-[11px] text-[#00C8FF] cursor-pointer disabled:opacity-50"
          >
            {syncingIds[row.id] ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            Sync
          </button>
          <button
            type="button"
            onClick={() => handleDelete(row)}
            aria-label={`Delete feed ${row.name}`}
            className="p-1.5 rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#FF4560] hover:border-[#FF4560]/40 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const healthyCount = feeds.filter((f) => f.status === 'ACTIVE').length;
  const errorCount = feeds.filter((f) => f.status === 'ERROR').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="soc-eyebrow">Feed Ingestion</span>
          <h1 className="text-xl font-bold text-[var(--text-primary)] mt-0.5">Feed Management</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Connect HTTP/HTTPS threat feeds or upload local CSV, TXT, JSON, and STIX 2.x files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncingAll}
            onClick={handleSyncAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[#00C8FF]/50 text-xs font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
          >
            {syncingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00C8FF]" /> : <RefreshCw className="h-3.5 w-3.5 text-[#00C8FF]" />}
            {syncingAll ? 'Syncing...' : 'Sync All Feeds'}
          </button>

          <button
            type="button"
            onClick={() => {
              setUploadError('');
              setUploadModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[#4169FF]/50 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-[#4169FF]" />
            Upload Feed
          </button>

          <button
            type="button"
            onClick={() => {
              setAddError('');
              setAddModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" />
            Add New Feed
          </button>
        </div>
      </div>

      {syncingAll && (
        <div className="soc-card rounded-lg px-4 py-3 border-[#00C8FF]/40 flex items-center gap-3 text-xs">
          <Loader2 className="h-4 w-4 animate-spin text-[#00C8FF] shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-[var(--text-primary)]">Parsing feed and removing duplicates...</p>
            <div className="h-1 mt-1.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
              <div className="h-full w-2/3 bg-gradient-to-r from-[#00C8FF] to-[#4169FF] animate-pulse rounded-full" />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="soc-card rounded-lg px-4 py-3 flex items-center justify-between">
          <div>
            <span className="soc-eyebrow">Connected Feeds</span>
            <p className="text-xl font-bold font-mono-tabular mt-0.5">{feeds.length}</p>
          </div>
          <Rss className="h-4 w-4 text-[#00C8FF]" />
        </div>
        <div className="soc-card rounded-lg px-4 py-3 flex items-center justify-between">
          <div>
            <span className="soc-eyebrow">Active Feeds</span>
            <p className="text-xl font-bold font-mono-tabular text-[#00D68F] mt-0.5">{healthyCount}</p>
          </div>
          <CheckCircle2 className="h-4 w-4 text-[#00D68F]" />
        </div>
        <div className="soc-card rounded-lg px-4 py-3 flex items-center justify-between">
          <div>
            <span className="soc-eyebrow">Feed Errors</span>
            <p className="text-xl font-bold font-mono-tabular text-[#FF4560] mt-0.5">{errorCount}</p>
          </div>
          <RefreshCw className="h-4 w-4 text-[#FF4560]" />
        </div>
      </div>

      <SortableTable
        caption="Configured Threat Intelligence Feeds"
        columns={columns}
        rows={feeds}
        emptyTitle="No feeds connected yet"
        emptyDescription="Add a feed URL or upload a CSV, TXT, JSON, or STIX file to start collecting IOCs."
        emptyAction={{
          label: 'Add Feed',
          onClick: () => {
            setAddError('');
            setAddModalOpen(true);
          },
        }}
        loading={loading}
      />

      <ModalDialog
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Threat Intelligence Feed"
        subtitle="Provide an HTTP/HTTPS feed URL or paste IOC data directly."
      >
        <form onSubmit={handleAddFeedSubmit} className="space-y-4" noValidate>
          <div>
            <label className="soc-eyebrow block mb-1.5">Feed Source Name</label>
            <input
              type="text"
              required
              value={newFeed.name}
              onChange={(e) => setNewFeed({ ...newFeed, name: e.target.value })}
              placeholder="Enter feed name"
              className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label className="soc-eyebrow block mb-1.5">Feed URL</label>
            <input
              type="url"
              required
              value={newFeed.url}
              onChange={(e) => setNewFeed({ ...newFeed, url: e.target.value })}
              placeholder="https://..."
              className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular text-[var(--text-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="soc-eyebrow block mb-1.5">Format</label>
              <select
                value={newFeed.format}
                onChange={(e) => setNewFeed({ ...newFeed, format: e.target.value })}
                className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
              >
                <option value="CSV">CSV</option>
                <option value="TXT">TXT</option>
                <option value="JSON">JSON</option>
                <option value="STIX">STIX 2.x</option>
              </select>
            </div>
            <div>
              <label className="soc-eyebrow block mb-1.5">Feed Category</label>
              <input
                type="text"
                required
                value={newFeed.category}
                onChange={(e) => setNewFeed({ ...newFeed, category: e.target.value })}
                className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="soc-eyebrow block mb-1.5">Optional Inline Content</label>
            <textarea
              rows={3}
              value={newFeed.raw_content}
              onChange={(e) => setNewFeed({ ...newFeed, raw_content: e.target.value })}
              placeholder="Paste CSV, TXT, JSON, or STIX indicators directly, or leave blank to fetch from the URL..."
              className="w-full p-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular text-[var(--text-primary)]"
            />
          </div>
          {addError && <p className="text-xs text-[#FF4560]">{addError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-3 py-1.5 rounded border border-[var(--border-default)] text-xs text-[var(--text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingUrl}
              className="px-4 py-1.5 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {submittingUrl ? 'Saving...' : 'Save & Ingest Feed'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title="Upload Local IOC File"
        subtitle="Supports CSV, TXT, JSON, and STIX 2.x bundle files."
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4" noValidate>
          <div>
            <label className="soc-eyebrow block mb-1.5">Feed Name</label>
            <input
              type="text"
              required
              value={uploadForm.name}
              onChange={(e) => setUploadForm({ ...uploadForm, name: e.target.value })}
              placeholder="Enter feed name"
              className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="soc-eyebrow block mb-1.5">Format</label>
              <select
                value={uploadForm.format}
                onChange={(e) => setUploadForm({ ...uploadForm, format: e.target.value })}
                className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
              >
                <option value="CSV">CSV</option>
                <option value="TXT">TXT</option>
                <option value="JSON">JSON</option>
                <option value="STIX">STIX 2.x</option>
              </select>
            </div>
            <div>
              <label className="soc-eyebrow block mb-1.5">Category</label>
              <input
                type="text"
                required
                value={uploadForm.category}
                onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value })}
                className="w-full h-9 px-3 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="soc-eyebrow block mb-1.5">Select File</label>
            <input
              type="file"
              required
              accept=".csv,.txt,.json,.stix"
              onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
              className="w-full text-xs text-[var(--text-secondary)] file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-[#00C8FF]/15 file:text-[#00C8FF] file:font-semibold cursor-pointer"
            />
          </div>
          {uploadError && <p className="text-xs text-[#FF4560]">{uploadError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="px-3 py-1.5 rounded border border-[var(--border-default)] text-xs text-[var(--text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingFile}
              className="px-4 py-1.5 rounded bg-gradient-to-r from-[#00C8FF] to-[#4169FF] text-[#080D18] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {submittingFile ? 'Parsing...' : 'Upload & Parse IOCs'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
