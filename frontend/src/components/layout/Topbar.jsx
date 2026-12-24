import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { formatFullTimestamp, formatRelativeTime } from '../../lib/api';
import { NAV_ITEMS } from './Sidebar';

export function Topbar({
  activeTab,
  user,
  health,
  onOpenMobileMenu,
  globalSearch,
  onGlobalSearchSubmit,
  onSyncAll,
  syncing,
  notifications = [],
  onLogout,
  onNavigate,
}) {
  const { theme, toggleTheme } = useTheme();
  const [searchValue, setSearchValue] = useState(globalSearch || '');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    onGlobalSearchSubmit(searchValue.trim());
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);
  const isOperational = health?.status === 'OPERATIONAL';

  return (
    <header className="sticky top-0 z-30 h-14 soc-glass border-b px-4 lg:px-6 flex items-center justify-between gap-3 no-print">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 rounded border border-[var(--border-default)] text-[var(--text-primary)]"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="hidden md:flex items-center gap-2 text-xs shrink-0 pr-3 border-r border-[var(--border-subtle)]">
          <span className="font-mono-tabular text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            SOC
          </span>
          <span className="text-[var(--text-muted)]">/</span>
          <span className="font-semibold text-[var(--text-primary)]">
            {activeNav?.label || 'Overview'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="relative flex-1 max-w-md">
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Query indicator (IP, domain, hash, URL, email)..."
            aria-label="Global IOC search"
            className="w-full h-8 pl-8 pr-8 rounded bg-[var(--bg-input)] border border-[var(--border-default)] text-xs font-mono-tabular text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] transition-colors"
          />
          <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[9px] font-mono-tabular text-[var(--text-muted)] border border-[var(--border-subtle)] rounded absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
            /
          </kbd>
        </form>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden xl:flex items-center divide-x divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded bg-[var(--bg-card)] text-[11px] font-mono-tabular">
          <div className="flex items-center gap-1.5 px-2.5 py-1">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isOperational ? 'bg-[#00D68F]' : 'bg-[#FFB020]'
              }`}
            />
            <span className="text-[var(--text-primary)]">{health?.status || 'INIT'}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 text-[var(--text-secondary)]">
            <Clock className="h-3 w-3 text-[var(--accent-primary)]" />
            <span>{formatRelativeTime(health?.last_sync)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onSyncAll}
          disabled={syncing}
          title="Synchronize all enabled feeds"
          className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[var(--accent-primary)]/60 text-[11px] font-mono-tabular font-medium text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 text-[var(--accent-primary)] ${syncing ? 'animate-spin' : ''}`} />
          <span>
            {syncing ? 'SYNCING' : `${health?.active_feeds ?? 0}/${health?.total_feeds ?? 0} FEEDS`}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="h-8 w-8 inline-flex items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-[#FFB020]" /> : <Moon className="h-3.5 w-3.5 text-[#3B5BDB]" />}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label="Open SOC notifications"
            aria-expanded={notifOpen}
            className="relative h-8 w-8 inline-flex items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 h-3.5 min-w-[14px] px-1 rounded-full bg-[#FF4560] text-white text-[9px] font-mono-tabular font-bold flex items-center justify-center">
                {notifications.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-md soc-card border-[var(--border-default)] shadow-2xl p-3 z-40">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-subtle)]">
                <span className="soc-eyebrow">Recent Activity</span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onNavigate('logs');
                  }}
                  className="text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  View Activity Logs
                </button>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] py-3 text-center">No recent events</p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-2 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span
                          className={`text-[10px] font-mono-tabular font-semibold ${
                            n.status === 'ERROR'
                              ? 'text-[#FF4560]'
                              : n.status === 'WARNING'
                              ? 'text-[#FFB020]'
                              : 'text-[#00D68F]'
                          }`}
                        >
                          {n.event_type}
                        </span>
                        <span
                          title={formatFullTimestamp(n.timestamp)}
                          className="text-[10px] text-[var(--text-muted)] font-mono-tabular"
                        >
                          {formatRelativeTime(n.timestamp)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{n.summary}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
            className="h-8 flex items-center gap-2 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
          >
            <UserCircle2 className="h-4 w-4 text-[var(--accent-primary)]" />
            <span className="hidden md:inline text-xs font-medium text-[var(--text-primary)]">
              {user?.full_name || 'Analyst'}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-md soc-card border-[var(--border-default)] shadow-2xl p-3 z-40">
              <div className="pb-2.5 mb-2 border-b border-[var(--border-subtle)]">
                <p className="text-xs font-semibold text-[var(--text-primary)]">{user?.full_name}</p>
                <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)] truncate">{user?.email}</p>
                <p className="text-[10px] text-[var(--accent-primary)] mt-1 font-medium">
                  {user?.role} • {user?.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs font-medium text-[#FF4560] hover:bg-[#FF4560]/10 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
