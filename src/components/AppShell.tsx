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
  } = useCrm();
  const [drawerOpen, setDrawerOpen] = useState(false);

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
        className={`fixed lg:static inset-y-0 left-0 z-40 w-60 min-h-screen bg-brand-navy text-on-brand-navy flex flex-col justify-between shrink-0 transition-transform duration-200 ease-out ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col">
          {/* Brand */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-brand-navy-muted">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-brand-navy rounded"
            >
              <div className="w-8 h-8 rounded bg-light-surface text-brand-navy flex items-center justify-center font-headline text-label-lg font-bold shrink-0">
                VVK
              </div>
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-on-brand-navy leading-tight">
                  Vijay Vallabh
                </span>
                <span className="font-body text-label-sm text-on-brand-navy-muted">
                  Client Follow-up CRM
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1 text-on-brand-navy-muted hover:text-on-brand-navy"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Primary" className="p-3 flex flex-col gap-1">
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded font-label text-label-lg transition-colors duration-120 text-left whitespace-nowrap ${
                    active
                      ? 'bg-brand-navy-muted text-on-brand-navy'
                      : 'text-on-brand-navy-muted hover:bg-brand-navy-muted/60 hover:text-on-brand-navy'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-light-error text-light-on-error font-mono text-label-sm tabular-nums shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className="p-3 border-t border-brand-navy-muted flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-brand-navy-muted text-on-brand-navy flex items-center justify-center font-label text-label-md shrink-0">
              {currentUser?.initials ?? 'VK'}
            </div>
            <div className="flex flex-col min-w-0">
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
            className="p-1.5 rounded text-on-brand-navy-muted hover:bg-brand-navy-muted hover:text-on-brand-navy transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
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

          <div className="flex items-center gap-3 shrink-0">
            {needsSheetsReauth && currentUser?.role === 'Admin' && (
              <button
                type="button"
                onClick={() => void reconnectGoogleSheets()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm hover:opacity-90 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  key
                </span>
                <span>Reconnect Google Sheets</span>
              </button>
            )}
            {route !== 'tutorial' && (
              <button
                type="button"
                onClick={() => navigate('tutorial')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap transition-colors"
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
        <main className={`p-4 lg:p-6 flex flex-col gap-6 w-full mx-auto ${maxWidthClass}`}>
          {children}
        </main>
      </div>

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
