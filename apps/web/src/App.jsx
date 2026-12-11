import { useCallback, useEffect, useState } from 'react';
import { DashboardShell } from './components/DashboardShell.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './context/useAuth.js';
import { apiRequest } from './lib/api.js';
import { usePathname } from './lib/router.js';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import { GuestCheckoutPage } from './pages/GuestCheckoutPage.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { PaymentRequestsPage } from './pages/PaymentRequestsPage.jsx';
import { ProvidersPage } from './pages/ProvidersPage.jsx';
import { ReconciliationPage } from './pages/ReconciliationPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { TransactionsPage } from './pages/TransactionsPage.jsx';
import { WorkspacesPage } from './pages/WorkspacesPage.jsx';

const AuthenticatedDashboard = ({ pathname, navigate }) => {
  const [workspaces, setWorkspaces] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [selectedScope, setSelectedScope] = useState('all');

  const loadShellData = useCallback(async () => {
    try {
      const [wsRes, accRes] = await Promise.all([
        apiRequest('/workspaces'),
        apiRequest('/accounts'),
      ]);
      setWorkspaces(wsRes.workspaces || []);
      setAccounts(accRes.accounts || []);
    } catch {
      // Page-level banners handle specific API errors cleanly.
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([apiRequest('/workspaces'), apiRequest('/accounts')])
      .then(([wsRes, accRes]) => {
        if (!active) return;
        setWorkspaces(wsRes.workspaces || []);
        setAccounts(accRes.accounts || []);
      })
      .catch(() => {
        // Page-level banners handle specific API errors cleanly.
      });
    return () => {
      active = false;
    };
  }, []);

  const renderPage = () => {
    if (pathname === '/workspaces') {
      return (
        <WorkspacesPage
          workspaces={workspaces}
          onRefreshShell={loadShellData}
        />
      );
    }

    if (pathname === '/providers') {
      return <ProvidersPage accounts={accounts} />;
    }

    if (pathname === '/payment-requests') {
      return <PaymentRequestsPage accounts={accounts} navigate={navigate} />;
    }

    if (pathname === '/transactions') {
      return <TransactionsPage />;
    }

    if (pathname === '/reconciliation') {
      return <ReconciliationPage accounts={accounts} />;
    }

    if (pathname === '/settings') {
      return <SettingsPage />;
    }

    return (
      <OverviewPage
        accounts={accounts}
        selectedScope={selectedScope}
        navigate={navigate}
      />
    );
  };

  return (
    <DashboardShell
      pathname={pathname}
      navigate={navigate}
      workspaces={workspaces}
      selectedScope={selectedScope}
      onChangeScope={setSelectedScope}
    >
      {renderPage()}
    </DashboardShell>
  );
};

const AppRouter = () => {
  const { isAuthenticated, loading } = useAuth();
  const { pathname, navigate } = usePathname();

  if (pathname.startsWith('/pay/')) {
    const publicCode = pathname.slice('/pay/'.length).split('/')[0];
    return <GuestCheckoutPage publicCode={publicCode} navigate={navigate} />;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading Jimma Open Pay...
      </div>
    );
  }

  if (!isAuthenticated) {
    if (pathname === '/login') {
      return <LoginPage navigate={navigate} />;
    }
    if (pathname === '/register') {
      return <RegisterPage navigate={navigate} />;
    }
    return <LandingPage navigate={navigate} />;
  }

  if (pathname === '/login' || pathname === '/register') {
    return <AuthenticatedDashboard pathname="/" navigate={navigate} />;
  }

  return <AuthenticatedDashboard pathname={pathname} navigate={navigate} />;
};

function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}

export default App;
