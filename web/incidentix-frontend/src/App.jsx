import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import {
  Button,
  EmptyState,
  Skeleton,
  ToastViewport,
} from './components/ui';
import {
  incidentixApi,
  useGetHealthQuery,
  useGetIncidentsQuery,
  useGetMeQuery,
  useLogoutMutation,
} from './store/api/incidentixApi';
import { clearSession, updateUser } from './store/slices/consoleSlice';
import { pushToast } from './store/slices/toastSlice';
import { matchRoute, useRouter } from './utils/router';

import { AuthPage } from './pages/AuthPage';
import { IncidentDetailPage } from './pages/IncidentDetailPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { LandingPage } from './pages/LandingPage';
import { LogsPage } from './pages/LogsPage';
import { MetricsPage } from './pages/MetricsPage';
import { OverviewPage } from './pages/OverviewPage';
import { ServerDetailPage } from './pages/ServerDetailPage';
import { ServersPage } from './pages/ServersPage';
import { SettingsPage } from './pages/SettingsPage';

const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((mod) => ({ default: mod.AdminPage }))
);

const ROUTE_TITLES = {
  dashboard: {
    title: 'Overview',
    subtitle: 'Fleet health, active incidents, and recent telemetry',
  },
  servers: {
    title: 'Servers',
    subtitle: 'Registered Linux hosts, heartbeats, and threshold presets',
  },
  'server-detail': {
    title: 'Server Details',
    subtitle: 'Host metadata, historical metrics, and scoped telemetry',
  },
  metrics: {
    title: 'Metrics',
    subtitle: 'Time-range CPU, memory, and disk telemetry series',
  },
  logs: {
    title: 'Logs Explorer',
    subtitle: 'Searchable journald & HTTP log stream with cursor pagination',
  },
  incidents: {
    title: 'Incidents',
    subtitle: 'Threshold breaches, log bursts, and resolution state',
  },
  'incident-detail': {
    title: 'Incident Investigation',
    subtitle: 'Timeline, captured metric snapshot, processes, and log slice',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Operator profile and Discord webhook alerting',
  },
  admin: {
    title: 'Administration',
    subtitle: 'Global users, workspace inventory, and retention maintenance',
  },
};

export function App() {
  const dispatch = useDispatch();
  const { pathname, navigate } = useRouter();
  const route = matchRoute(pathname);

  const token = useSelector((state) => state.console.token);
  const user = useSelector((state) => state.console.user);
  const lastRefreshedAt = useSelector((state) => state.console.lastRefreshedAt);
  const isFetchingAny = useSelector((state) =>
    Object.values(state[incidentixApi.reducerPath]?.queries || {}).some(
      (q) => q?.status === 'pending'
    )
  );
  const isAuthenticated = Boolean(token);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Keep user profile in sync when authenticated
  const meQ = useGetMeQuery(undefined, { skip: !isAuthenticated });
  useEffect(() => {
    if (meQ.data?.user) {
      dispatch(updateUser(meQ.data.user));
    }
  }, [meQ.data, dispatch]);

  const healthQ = useGetHealthQuery(undefined, { pollingInterval: 60000 });
  const openIncidentsQ = useGetIncidentsQuery(
    { status: 'open', limit: 100 },
    { skip: !isAuthenticated, pollingInterval: 30000 }
  );

  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();

  // Redirect guards between public auth routes and protected console routes
  const isPublicRoute =
    route.name === 'landing' || route.name === 'login' || route.name === 'signup';

  useEffect(() => {
    if (isAuthenticated && (route.name === 'login' || route.name === 'signup')) {
      navigate('/dashboard', { replace: true });
      return;
    }
    if (!isAuthenticated && !isPublicRoute) {
      navigate('/login', { replace: true });
      return;
    }
    if (route.name === 'admin' && isAuthenticated && user && user.role !== 'admin') {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, isPublicRoute, route.name, user, navigate]);

  const handleRefresh = useCallback(() => {
    dispatch(
      incidentixApi.util.invalidateTags([
        'Servers',
        'Metrics',
        'Logs',
        'Incidents',
        'Admin',
        'Me',
      ])
    );
  }, [dispatch]);

  // Keyboard shortcut: press 'r' outside text inputs to refresh active views
  useEffect(() => {
    if (!isAuthenticated || isPublicRoute) return undefined;
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (e.key === 'r') {
        e.preventDefault();
        handleRefresh();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthenticated, isPublicRoute, handleRefresh]);

  const handleLogout = async () => {
    try {
      await logout().unwrap();
    } catch {
      // Clear local session regardless of network outcome on logout
    }
    dispatch(clearSession());
    dispatch(incidentixApi.util.resetApiState());
    dispatch(pushToast({ type: 'info', title: 'Signed out' }));
    navigate('/', { replace: true });
  };

  if (route.name === 'landing') {
    return (
      <>
        <LandingPage onNavigate={navigate} isAuthenticated={isAuthenticated} />
        <ToastViewport />
      </>
    );
  }

  if (route.name === 'login' || route.name === 'signup') {
    return (
      <>
        <AuthPage key={route.name} mode={route.name} onNavigate={navigate} />
        <ToastViewport />
      </>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const headerMeta = ROUTE_TITLES[route.name] || {
    title: 'Console',
    subtitle: '',
  };
  const openIncidentsCount = openIncidentsQ.isSuccess ? openIncidentsQ.data.length : null;
  const apiStatus = healthQ.isSuccess && healthQ.data?.status === 'ok'
    ? 'connected'
    : healthQ.isLoading
      ? 'checking'
      : 'unreachable';

  return (
    <div className="flex h-screen overflow-hidden bg-[#09090b] text-zinc-100">
      <Sidebar
        activeRoute={route.name}
        onNavigate={navigate}
        user={user}
        openIncidentsCount={openIncidentsCount}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopBar
          title={headerMeta.title}
          subtitle={headerMeta.subtitle}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={handleRefresh}
          isRefreshing={isFetchingAny}
          lastRefreshedAt={lastRefreshedAt}
          apiStatus={apiStatus}
        />

        <main className="mx-auto min-h-0 w-full max-w-7xl flex-1 overflow-y-auto p-4 lg:p-6">
          {route.name === 'dashboard' && <OverviewPage onNavigate={navigate} />}
          {route.name === 'servers' && <ServersPage onNavigate={navigate} />}
          {route.name === 'server-detail' && (
            <ServerDetailPage serverId={route.params.id} onNavigate={navigate} />
          )}
          {route.name === 'metrics' && <MetricsPage />}
          {route.name === 'logs' && <LogsPage />}
          {route.name === 'incidents' && <IncidentsPage onNavigate={navigate} />}
          {route.name === 'incident-detail' && (
            <IncidentDetailPage
              incidentId={route.params.id}
              onNavigate={navigate}
            />
          )}
          {route.name === 'settings' && <SettingsPage />}
          {route.name === 'admin' && user?.role === 'admin' && (
            <Suspense
              fallback={
                <div className="space-y-3">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-64 w-full" />
                </div>
              }
            >
              <AdminPage currentUserId={user.id} />
            </Suspense>
          )}
          {route.name === 'not-found' && (
            <EmptyState
              title="Page not found"
              description={`No console route matches "${route.params.pathname}".`}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/dashboard')}
                >
                  Return to Overview
                </Button>
              }
            />
          )}
        </main>
      </div>

      <ToastViewport />
    </div>
  );
}

export default App;
