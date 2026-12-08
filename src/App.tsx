import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CrmProvider, useCrm } from './context/CrmContext';
import { CallHistoryPage } from './pages/CallHistoryPage';
import { ClientMasterPage } from './pages/ClientMasterPage';
import { ClientProfilePage } from './pages/ClientProfilePage';
import { CrmDashboardPage } from './pages/CrmDashboardPage';
import { DailyCallListPage } from './pages/DailyCallListPage';
import { FollowUpCalendarPage } from './pages/FollowUpCalendarPage';
import { LoginPage } from './pages/LoginPage';
import { LogInteractionPage } from './pages/LogInteractionPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { UsersRolesPage } from './pages/UsersRolesPage';

const CrmRouter: React.FC = () => {
  const { route, currentUser, authReady } = useCrm();

  if (!authReady || !currentUser || route === 'login') {
    return <LoginPage />;
  }

  switch (route) {
    case 'dashboard':
      return <CrmDashboardPage />;
    case 'daily-call-list':
      return <DailyCallListPage />;
    case 'client-master':
      return <ClientMasterPage />;
    case 'client-profile':
      return <ClientProfilePage />;
    case 'calendar':
      return <FollowUpCalendarPage />;
    case 'log-interaction':
      return <LogInteractionPage />;
    case 'call-history':
      return <CallHistoryPage />;
    case 'reports':
      return <ReportsPage />;
    case 'users-roles':
      return <UsersRolesPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <CrmDashboardPage />;
  }
};

export default function App() {
  return (
    <ErrorBoundary>
      <CrmProvider>
        <CrmRouter />
      </CrmProvider>
    </ErrorBoundary>
  );
}
