import React from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  GitFork,
  LayoutDashboard,
  Microscope,
  Rss,
  SearchCode,
  Settings,
  Shield,
  ShieldAlert,
  ShieldBan,
  X,
} from 'lucide-react';

export const NAV_GROUPS = [
  {
    group: 'OPERATIONS',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'threat-dashboard', label: 'Threat Dashboard', icon: ShieldAlert },
      { id: 'feeds', label: 'Feed Management', icon: Rss },
    ],
  },
  {
    group: 'INTELLIGENCE',
    items: [
      { id: 'explorer', label: 'IOC Explorer', icon: SearchCode },
      { id: 'correlation', label: 'IOC Correlation', icon: GitFork },
      { id: 'analysis', label: 'Threat Analysis', icon: Microscope },
    ],
  },
  {
    group: 'RESPONSE & AUDIT',
    items: [
      { id: 'blocklists', label: 'Blocklist Generator', icon: ShieldBan },
      { id: 'reports', label: 'Reports & Analytics', icon: FileBarChart2 },
      { id: 'logs', label: 'Activity Logs', icon: Activity },
    ],
  },
  {
    group: 'SYSTEM',
    items: [{ id: 'settings', label: 'Settings', icon: Settings }],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  highPriorityCount = 0,
}) {
  const renderNavList = (isCollapsed) => (
    <nav aria-label="Primary SOC Navigation" className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto">
      {NAV_GROUPS.map((section) => (
        <div key={section.group}>
          {!isCollapsed && (
            <p className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-[0.11em] text-[#5C6C84] uppercase">
              {section.group}
            </p>
          )}
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <div key={item.id} className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      onCloseMobile?.();
                    }}
                    aria-current={active ? 'page' : undefined}
                    title={isCollapsed ? item.label : undefined}
                    className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#152238] text-[#EAF2FF] border border-[#00C8FF]/25'
                        : 'text-[#8493AA] hover:text-[#EAF2FF] hover:bg-white/[0.04] border border-transparent'
                    } ${isCollapsed ? 'justify-center px-2' : ''}`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1 bottom-1 w-[2px] bg-[#00C8FF]"
                      />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#00C8FF]' : 'text-[#8493AA] group-hover:text-[#EAF2FF]'
                      }`}
                    />
                    {!isCollapsed && (
                      <span className="truncate flex-1 text-left">{item.label}</span>
                    )}
                    {!isCollapsed && item.id === 'correlation' && highPriorityCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold rounded bg-[#FF4560]/15 text-[#FF4560] border border-[#FF4560]/30">
                        {highPriorityCount}
                      </span>
                    )}
                  </button>

                  {isCollapsed && (
                    <div
                      role="tooltip"
                      className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity fixed left-[72px] -translate-y-7 z-50 px-2.5 py-1 rounded bg-[#111B2D] text-[#EAF2FF] text-[11px] font-medium border border-white/15 shadow-xl whitespace-nowrap"
                    >
                      {item.label}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#0A1020] text-[#EAF2FF] border-r border-white/[0.08] transition-[width] duration-200 ease-out no-print ${
          collapsed ? 'w-[64px]' : 'w-[236px]'
        }`}
      >
        <div className={`h-14 flex items-center border-b border-white/[0.08] px-3.5 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded bg-[#111B2D] border border-[#00C8FF]/40 flex items-center justify-center shrink-0">
              <Shield className="h-4 w-4 text-[#00C8FF]" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-[0.16em] text-[#EAF2FF] leading-none">
                  THREATINTEL
                </p>
                <p className="text-[9px] font-mono-tabular text-[#8493AA] tracking-wider mt-1">
                  SOC WORKSPACE
                </p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="p-1 rounded text-[#8493AA] hover:text-[#EAF2FF] hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-2.5">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="p-1 rounded text-[#8493AA] hover:text-[#EAF2FF] hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {renderNavList(collapsed)}

        <div className="px-3 py-2.5 border-t border-white/[0.08] space-y-2">
          {!collapsed ? (
            <>
              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#8493AA]">
                <span>RULE ENGINE</span>
                <span className="inline-flex items-center gap-1.5 text-[#00D68F]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00D68F]" />
                  ACTIVE
                </span>
              </div>
              <div className="pt-1.5 border-t border-white/[0.06] text-[10px] text-[#5C6C84] leading-snug">
                <p>Built by Vivek Kumar</p>
                <a
                  href="https://github.com/vsrajput45/threatintel-soc"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-tabular text-[#8493AA] hover:text-[#00C8FF] transition-colors truncate block"
                >
                  github.com/vsrajput45/threatintel-soc
                </a>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#00D68F]" title="Rule-based scoring active" />
              <a
                href="https://github.com/vsrajput45/threatintel-soc"
                target="_blank"
                rel="noreferrer"
                title="Built by Vivek Kumar · github.com/vsrajput45/threatintel-soc"
                className="text-[9px] font-mono-tabular text-[#8493AA] hover:text-[#00C8FF]"
              >
                GH
              </a>
            </div>
          )}
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[252px] max-w-[85vw] bg-[#0A1020] text-[#EAF2FF] flex flex-col border-r border-white/10 shadow-2xl">
            <div className="h-14 flex items-center justify-between px-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded bg-[#111B2D] border border-[#00C8FF]/40 flex items-center justify-center">
                  <Shield className="h-4 w-4 text-[#00C8FF]" />
                </div>
                <div>
                  <p className="text-xs font-bold tracking-[0.16em]">THREATINTEL</p>
                  <p className="text-[9px] font-mono-tabular text-[#8493AA]">SOC WORKSPACE</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-1.5 rounded text-[#8493AA] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavList(false)}
            <div className="px-3.5 py-2.5 border-t border-white/[0.08] text-[10px] text-[#5C6C84] leading-snug">
              <p>Built by Vivek Kumar</p>
              <a
                href="https://github.com/vsrajput45/threatintel-soc"
                target="_blank"
                rel="noreferrer"
                className="font-mono-tabular text-[#8493AA] hover:text-[#00C8FF] transition-colors truncate block"
              >
                github.com/vsrajput45/threatintel-soc
              </a>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
