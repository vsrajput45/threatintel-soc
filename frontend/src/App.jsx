import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import {
  apiRequest,
  clearAuthSession,
  getStoredToken,
  getStoredUser,
} from './lib/api';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { IOCDetailDrawer } from './components/ioc/IOCDetailDrawer';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ThreatDashboardPage } from './pages/ThreatDashboardPage';
import { FeedManagementPage } from './pages/FeedManagementPage';
import { IOCExplorerPage } from './pages/IOCExplorerPage';
import { CorrelationPage } from './pages/CorrelationPage';
import { ThreatAnalysisPage } from './pages/ThreatAnalysisPage';
import { BlocklistGeneratorPage } from './pages/BlocklistGeneratorPage';
import { ReportsPage } from './pages/ReportsPage';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { SettingsPage } from './pages/SettingsPage';

function SOCWorkspace() {
  const { addToast } = useToast();
  const [user, setUser] = useState(() => (getStoredToken() ? getStoredUser() : null));
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [highPriorityCount, setHighPriorityCount] = useState(0);
  const [syncingAll, setSyncingAll] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [drawerIocId, setDrawerIocId] = useState(null);
  const [analysisIocId, setAnalysisIocId] = useState(null);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const loadChromeTelemetry = useCallback(async () => {
    try {
      const h = await apiRequest('/api/health');
      setHealth(h);
      if (getStoredToken()) {
        const [logsRes, dashRes] = await Promise.all([
          apiRequest('/api/logs?page=1&page_size=6'),
          apiRequest('/api/dashboard/summary?days=14'),
        ]);
        setNotifications(logsRes.items || []);
        setHighPriorityCount(dashRes.kpis?.high_priority_correlated || 0);
      }
    } catch {
      // handled gracefully by views
    }
  }, []);

  useEffect(() => {
    const onUnauth = () => {
      setUser(null);
      addToast('Session expired. Please re-authenticate.', 'warning', 'Session Ended');
    };
    window.addEventListener('threatintel:unauthorized', onUnauth);
    return () => window.removeEventListener('threatintel:unauthorized', onUnauth);
  }, [addToast]);

  useEffect(() => {
    if (!user) return;
    apiRequest('/api/auth/me')
      .then((me) => setUser(me))
      .catch(() => {
        clearAuthSession();
        setUser(null);
      });
  }, []);

  useEffect(() => {
    if (!user) return;
    loadChromeTelemetry();
  }, [user, refreshKey, loadChromeTelemetry]);

  const handleGlobalSearch = (query) => {
    setGlobalSearchQuery(query);
    setActiveTab('explorer');
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await apiRequest('/api/feeds/sync-all', { method: 'POST' });
      addToast(`Synchronized ${res.synced_count} feeds.`, 'success', 'Feed Sync Complete');
      triggerRefresh();
    } catch (err) {
      addToast(err.message, 'error', 'Sync Failed');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    addToast('Signed out of ThreatIntel SOC.', 'info');
  };

  if (!user) {
    return <LoginPage onAuthenticated={(authenticatedUser) => setUser(authenticatedUser)} />;
  }

  const renderPage = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <OverviewPage
            onOpenIOC={(id) => setDrawerIocId(id)}
            onNavigate={setActiveTab}
            refreshKey={refreshKey}
          />
        );
      case 'threat-dashboard':
        return (
          <ThreatDashboardPage
            onOpenIOC={(id) => setDrawerIocId(id)}
            refreshKey={refreshKey}
          />
        );
      case 'feeds':
        return <FeedManagementPage onDataChanged={triggerRefresh} />;
      case 'explorer':
        return (
          <IOCExplorerPage
            initialSearch={globalSearchQuery}
            onOpenIOC={(id) => setDrawerIocId(id)}
            refreshKey={refreshKey}
          />
        );
      case 'correlation':
        return (
          <CorrelationPage
            onOpenIOC={(id) => setDrawerIocId(id)}
            onDataChanged={triggerRefresh}
            refreshKey={refreshKey}
          />
        );
      case 'analysis':
        return (
          <ThreatAnalysisPage
            selectedIocId={analysisIocId}
            onSelectIocId={setAnalysisIocId}
            refreshKey={refreshKey}
          />
        );
      case 'blocklists':
        return <BlocklistGeneratorPage refreshKey={refreshKey} />;
      case 'reports':
        return (
          <ReportsPage
            onOpenIOC={(id) => setDrawerIocId(id)}
            refreshKey={refreshKey}
          />
        );
      case 'logs':
        return <ActivityLogsPage refreshKey={refreshKey} />;
      case 'settings':
        return <SettingsPage onDataChanged={triggerRefresh} />;
      default:
        return (
          <OverviewPage
            onOpenIOC={(id) => setDrawerIocId(id)}
            onNavigate={setActiveTab}
            refreshKey={refreshKey}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex soc-grid-bg text-[var(--text-primary)]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        highPriorityCount={highPriorityCount}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          activeTab={activeTab}
          user={user}
          health={health}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          globalSearch={globalSearchQuery}
          onGlobalSearchSubmit={handleGlobalSearch}
          onSyncAll={handleSyncAll}
          syncing={syncingAll}
          notifications={notifications}
          onLogout={handleLogout}
          onNavigate={setActiveTab}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <IOCDetailDrawer
        iocId={drawerIocId}
        open={drawerIocId !== null}
        onClose={() => setDrawerIocId(null)}
        onUpdated={triggerRefresh}
        onInspectInAnalysis={(id) => {
          setAnalysisIocId(id);
          setActiveTab('analysis');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <SOCWorkspace />
      </ToastProvider>
    </ThemeProvider>
  );
}
