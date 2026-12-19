import React, { useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { PageRoute } from '../types/crm';

interface AppShellProps {
  title: string;
  breadcrumbBack?: {
    label: string;
    route: PageRoute;
  };
  headerRight?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  breadcrumbBack,
  headerRight,
  maxWidthClass = 'max-w-7xl',
  children,
}) => {
  const {
    currentUser,
    route,
    callListQueue,
    navigate,
    logout,
    toastMessage,
    dismissToast,
    needsSheetsReauth,
    reconnectGoogleSheets,
    dataLoading,
    settings,
    syncStatus,
    syncSummary,
    nextSyncCountdown,
    runOneClickSync,
    clearSyncSummary,
  } = useCrm();
  const SIDEBAR_COLLAPSED_KEY = 'vvk_crm_sidebar_collapsed';
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // Ignore storage errors in restricted browsing contexts
      }
      return next;
    });
  };

  const isAdmin = currentUser?.role === 'Admin';
  const isPrivileged = currentUser?.role === 'Admin' || currentUser?.role === 'Manager';

  const navItems: { id: PageRoute; label: string; icon: string; badge?: number }[] = [
    { id: 'dashboard', label: 'CRM Dashboard', icon: 'dashboard' },
    {
      id: 'daily-call-list',
      label: 'Daily Call List',
      icon: 'phone_in_talk',
      badge: callListQueue.length,
    },
    { id: 'client-master', label: 'Client Master', icon: 'table_chart' },
    { id: 'calendar', label: 'Follow-up Calendar', icon: 'calendar_month' },
    { id: 'log-interaction', label: 'Log Interaction', icon: 'add_call' },
    { id: 'call-history', label: 'Call History', icon: 'history' },
    { id: 'reports', label: 'Reports', icon: 'bar_chart' },
    ...(isPrivileged
      ? [{ id: 'users-roles' as PageRoute, label: 'Users & Audit', icon: 'manage_accounts' }]
      : []),
    { id: 'settings', label: 'Settings & Sync', icon: 'settings' },
    { id: 'tutorial', label: 'Tutorial & Guide', icon: 'menu_book' },
  ];

  const isNavActive = (itemRoute: PageRoute) => {
    if (itemRoute === 'client-master' && route === 'client-profile') return true;
    return route === itemRoute;
  };

  const handleNavClick = (target: PageRoute) => {
    setDrawerOpen(false);
    navigate(target);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-background text-light-on-surface">
      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 bg-light-on-surface/40 z-30 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Navy Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-60 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-60'
        } min-h-screen bg-brand-navy text-on-brand-navy flex flex-col justify-between shrink-0 transition-[width,transform] duration-200 ease-out ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col">
          {/* Brand & Collapse/Expand Toggle */}
          <div
            className={`h-16 px-4 flex items-center justify-between border-b border-brand-navy-muted ${
              sidebarCollapsed ? 'lg:px-1.5 lg:gap-1.5' : 'gap-2'
            }`}
          >
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              title={sidebarCollapsed ? 'Vijay Vallabh CRM' : undefined}
              className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-brand-navy rounded"
            >
              <div className="w-8 h-8 rounded bg-light-surface text-brand-navy flex items-center justify-center font-headline text-label-lg font-bold shrink-0">
                VVK
              </div>
              <div className={`flex flex-col min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <span className="font-headline text-title-md text-on-brand-navy leading-tight truncate">
                  Vijay Vallabh
                </span>
                <span className="font-body text-label-sm text-on-brand-navy-muted truncate">
                  Client Follow-up CRM
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded text-on-brand-navy-muted hover:bg-brand-navy-muted hover:text-on-brand-navy transition-colors shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-brand-navy"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {sidebarCollapsed ? 'chevron_right' : 'chevron_left'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1 text-on-brand-navy-muted hover:text-on-brand-navy shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav
            aria-label="Primary"
            className={`p-3 flex flex-col gap-1 ${sidebarCollapsed ? 'lg:px-2.5' : ''}`}
          >
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              const tooltipText =
                typeof item.badge === 'number' ? `${item.label} (${item.badge})` : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={sidebarCollapsed ? tooltipText : undefined}
                  title={sidebarCollapsed ? tooltipText : undefined}
                  className={`group relative w-full flex items-center justify-between px-3 py-2 rounded font-label text-label-lg transition-colors duration-120 text-left whitespace-nowrap ${
                    sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                  } ${
                    active
                      ? 'bg-brand-navy-muted text-on-brand-navy'
                      : 'text-on-brand-navy-muted hover:bg-brand-navy-muted/60 hover:text-on-brand-navy'
                  }`}
                >
                  <span
                    className={`flex items-center gap-3 min-w-0 ${sidebarCollapsed ? 'lg:gap-0' : ''}`}
                  >
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                      {item.label}
                    </span>
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full bg-light-error text-light-on-error font-mono text-label-sm tabular-nums shrink-0 ${
                        sidebarCollapsed
                          ? 'lg:absolute lg:top-0.5 lg:right-1.5 lg:px-1 lg:py-0 lg:text-[10px] lg:leading-tight'
                          : ''
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {sidebarCollapsed && (
                    <span
                      role="tooltip"
                      className="hidden lg:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 px-2.5 py-1.5 rounded bg-brand-navy text-on-brand-navy border border-brand-navy-muted shadow-lg font-label text-label-sm whitespace-nowrap"
                    >
                      {tooltipText}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Admin 1-Click Sync Quick Action */}
          {isAdmin && (
            <div
              className={`px-3 pt-2 pb-1 border-t border-brand-navy-muted/50 mt-1 ${
                sidebarCollapsed ? 'lg:px-2.5' : ''
              }`}
            >
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void runOneClickSync({ interactive: true })}
                aria-label={
                  sidebarCollapsed
                    ? syncStatus === 'syncing'
                      ? 'Syncing Google Sheets'
                      : 'Sync Now'
                    : undefined
                }
                className={`group relative w-full flex items-center justify-between px-3 py-2 rounded bg-brand-navy-muted/70 text-on-brand-navy border border-on-brand-navy-muted/20 font-label text-label-sm hover:bg-brand-navy-muted transition-colors text-left ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                }`}
                title={
                  settings.autoSyncEnabled
                    ? `1-Click Google Sheets Sync (Auto-Sync ON · Next check ${nextSyncCountdown || '~15m'})`
                    : '1-Click Google Sheets Sync'
                }
              >
                <span className={`flex items-center gap-2 min-w-0 ${sidebarCollapsed ? 'lg:gap-0' : ''}`}>
                  <span
                    className={`material-symbols-outlined text-[18px] shrink-0 ${
                      syncStatus === 'syncing' ? 'animate-spin text-accent-blue' : ''
                    }`}
                  >
                    sync
                  </span>
                  <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                    {syncStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
                  </span>
                </span>
                {settings.autoSyncEnabled && (
                  <>
                    <span
                      className={`text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-success/20 text-success shrink-0 ${
                        sidebarCollapsed ? 'lg:hidden' : ''
                      }`}
                    >
                      AUTO
                    </span>
                    {sidebarCollapsed && (
                      <span
                        className="hidden lg:block absolute top-1 right-1.5 w-2 h-2 rounded-full bg-success"
                        aria-hidden="true"
                      />
                    )}
                  </>
                )}
                {sidebarCollapsed && (
                  <span
                    role="tooltip"
                    className="hidden lg:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 px-2.5 py-1.5 rounded bg-brand-navy text-on-brand-navy border border-brand-navy-muted shadow-lg font-label text-label-sm whitespace-nowrap"
                  >
                    {syncStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
                    {settings.autoSyncEnabled ? ' · AUTO' : ''}
                  </span>
                )}
              </button>
              {settings.lastSyncAt && (
                <div
                  className={`px-1 pt-1.5 text-[11px] font-mono text-on-brand-navy-muted truncate ${
                    sidebarCollapsed ? 'lg:hidden' : ''
                  }`}
                >
                  Last: {settings.lastSyncAt.split('·')[0]?.trim()}
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Footer */}
        <div
          className={`p-3 border-t border-brand-navy-muted flex items-center justify-between gap-2 ${
            sidebarCollapsed ? 'lg:flex-col lg:px-2 lg:gap-2' : ''
          }`}
        >
          <div
            className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'lg:gap-0' : ''}`}
            title={
              sidebarCollapsed
                ? `${currentUser?.displayName ?? 'Team Member'} (${currentUser?.role ?? 'Salesperson'})`
                : undefined
            }
          >
            <div className="w-8 h-8 rounded-full bg-brand-navy-muted text-on-brand-navy flex items-center justify-center font-label text-label-md shrink-0">
              {currentUser?.initials ?? 'VK'}
            </div>
            <div className={`flex flex-col min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <span className="font-label text-label-md text-on-brand-navy truncate">
                {currentUser?.displayName ?? 'Team Member'}
              </span>
              <span className="font-body text-label-sm text-on-brand-navy-muted truncate">
                {currentUser?.role ?? 'Salesperson'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign out"
            title="Sign out"
            className="group relative p-1.5 rounded text-on-brand-navy-muted hover:bg-brand-navy-muted hover:text-on-brand-navy transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
            {sidebarCollapsed && (
              <span
                role="tooltip"
                className="hidden lg:block pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 px-2.5 py-1.5 rounded bg-brand-navy text-on-brand-navy border border-brand-navy-muted shadow-lg font-label text-label-sm whitespace-nowrap"
              >
                Sign out
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 transition-all duration-200 ease-out">
        {/* Top Bar */}
        <header className="h-16 bg-light-surface border-b border-light-outline-variant px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded border border-light-outline-variant text-light-on-surface shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>

            {breadcrumbBack && (
              <>
                <button
                  type="button"
                  onClick={() => navigate(breadcrumbBack.route)}
                  className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_back
                  </span>
                  <span className="hidden sm:inline">{breadcrumbBack.label}</span>
                </button>
                <span className="text-light-outline-variant shrink-0">/</span>
              </>
            )}

            <h1 className="font-headline text-headline-sm sm:text-headline-md text-light-on-surface truncate">
              {title}
            </h1>
            {dataLoading && (
              <span className="font-mono text-label-sm text-light-on-surface-variant whitespace-nowrap">
                Refreshing...
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Top Bar 1-Click Sync Now Button for Admin */}
            {isAdmin && (
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void runOneClickSync({ interactive: true })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-label text-label-sm transition-colors whitespace-nowrap border shadow-xs ${
                  syncStatus === 'syncing'
                    ? 'bg-light-surface-container text-light-on-surface-variant border-light-outline-variant cursor-wait'
                    : syncStatus === 'error'
                    ? 'bg-light-error-container text-light-on-error-container border-light-error/40 hover:opacity-90'
                    : 'bg-brand-navy text-on-brand-navy border-brand-navy hover:bg-brand-navy-muted'
                }`}
                title={
                  settings.autoSyncEnabled
                    ? `1-Click Google Sheets Sync (Auto-Sync ON · Next check ${nextSyncCountdown || '~15m'})`
                    : '1-Click Google Sheets Sync'
                }
              >
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    syncStatus === 'syncing' ? 'animate-spin text-accent-blue' : ''
                  }`}
                  aria-hidden="true"
                >
                  sync
                </span>
                <span className="hidden sm:inline">
                  {syncStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
                </span>
                <span className="sm:hidden">Sync</span>
                {settings.autoSyncEnabled && (
                  <span
                    className="w-2 h-2 rounded-full bg-success ring-2 ring-light-surface shrink-0"
                    title="Auto-Sync active (periodic 15 min check)"
                  />
                )}
              </button>
            )}

            {needsSheetsReauth && isAdmin && (
              <button
                type="button"
                onClick={() => void reconnectGoogleSheets()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm hover:opacity-90 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  key
                </span>
                <span className="hidden sm:inline">Reconnect Google Sheets</span>
                <span className="sm:hidden">Reconnect</span>
              </button>
            )}

            {route !== 'tutorial' && (
              <button
                type="button"
                onClick={() => navigate('tutorial')}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap transition-colors"
                title="Open System Tutorial & PDF Guide"
              >
                <span className="material-symbols-outlined text-[16px]">menu_book</span>
                <span>Tutorial &amp; PDF</span>
              </button>
            )}
            {headerRight}
          </div>
        </header>

        {/* Main Content */}
        <main
          className={`p-4 lg:p-6 flex flex-col gap-6 w-full mx-auto transition-[max-width] duration-200 ease-out ${
            sidebarCollapsed && maxWidthClass === 'max-w-7xl' ? 'max-w-full' : maxWidthClass
          }`}
        >
          {children}
        </main>
      </div>

      {/* 1-Click Sync Summary Dialog */}
      {syncSummary && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={clearSyncSummary}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/50 backdrop-blur-xs cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-light-surface rounded-lg border border-light-outline-variant shadow-xl max-w-md w-full p-5 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 cursor-default"
          >
            <header className="flex items-center justify-between pb-3 border-b border-light-outline-variant">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">cloud_done</span>
                </div>
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    Sync Summary
                  </h3>
                  <p className="font-mono text-label-sm text-light-on-surface-variant">
                    {syncSummary.completedAtIst}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearSyncSummary}
                aria-label="Close summary"
                className="p-1 text-light-on-surface-variant hover:text-light-on-surface rounded"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>

            <p className="font-body text-body-sm text-light-on-surface">
              {syncSummary.message}
            </p>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2.5 rounded bg-success-container/40 border border-success/30">
                <span className="font-headline text-headline-sm text-success block">
                  +{syncSummary.addedCount}
                </span>
                <span className="font-label text-label-sm text-light-on-surface">New Clients</span>
              </div>
              <div className="p-2.5 rounded bg-info-container/40 border border-accent-blue/30">
                <span className="font-headline text-headline-sm text-accent-blue block">
                  ~{syncSummary.updatedCount}
                </span>
                <span className="font-label text-label-sm text-light-on-surface">Updated</span>
              </div>
              <div className="p-2.5 rounded bg-light-surface-container border border-light-outline-variant">
                <span className="font-headline text-headline-sm text-light-on-surface block">
                  ={syncSummary.unchangedCount}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant">Unchanged</span>
              </div>
              <div className="p-2.5 rounded bg-warning-container/40 border border-warning/30">
                <span className="font-headline text-headline-sm text-warning block">
                  -{syncSummary.archivedCount}
                </span>
                <span className="font-label text-label-sm text-light-on-surface">Archived</span>
              </div>
            </div>

            {syncSummary.skippedSampleCount > 0 && (
              <p className="font-body text-label-sm text-light-on-surface-variant bg-light-surface-container px-3 py-1.5 rounded">
                Note: {syncSummary.skippedSampleCount} sample row(s) safely excluded from database.
              </p>
            )}

            {syncSummary.error && (
              <p className="font-body text-body-sm text-light-error bg-light-error-container/40 p-2.5 rounded border border-light-error">
                {syncSummary.error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              {route !== 'client-master' && (
                <button
                  type="button"
                  onClick={() => {
                    clearSyncSummary();
                    navigate('client-master');
                  }}
                  className="px-3.5 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low"
                >
                  View Client Master
                </button>
              )}
              <button
                type="button"
                onClick={clearSyncSummary}
                className="px-4 py-1.5 rounded bg-brand-navy text-on-brand-navy font-label text-label-sm hover:bg-brand-navy-muted"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-md bg-brand-navy text-on-brand-navy border border-brand-navy-muted shadow-lg max-w-sm"
        >
          <span
            className="material-symbols-outlined text-[18px] text-success-container shrink-0"
            aria-hidden="true"
          >
            check_circle
          </span>
          <span className="font-body text-body-sm flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="p-0.5 text-on-brand-navy-muted hover:text-on-brand-navy"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}
    </div>
  );
};

