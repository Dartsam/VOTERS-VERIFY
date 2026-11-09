// App.jsx — routes all 6 modules together
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './shared/context/AuthContext.jsx';
import { PageLoader } from './shared/components/ui/index.jsx';

// Module 5: Admin pages
import { LoginPage }          from './modules/admin/pages/LoginPage.jsx';
import { DashboardPage }      from './modules/admin/pages/DashboardPage.jsx';
import { ElectionsPage }      from './modules/admin/pages/ElectionsPage.jsx';
import { ElectionDetailPage } from './modules/admin/pages/ElectionDetailPage.jsx';
import { ResultsPage }        from './modules/admin/pages/ResultsPage.jsx';
import { LogsPage }           from './modules/admin/pages/LogsPage.jsx';

// Module 1: Registration page (used inside admin portal)
import { RegistrationPage }   from './modules/registration/components/RegistrationPage.jsx';

// Module 3: Voter kiosk (Modules 2 + 3)
import { KioskPage }          from './modules/voting/components/KioskPage.jsx';

// Module 6: Public results
import { PublicResultsPage }  from './modules/results/components/PublicResultsPage.jsx';

// Admin layout wrapper for registration module
import { AdminLayout } from './modules/admin/components/AdminLayout.jsx';

function RequireAdmin({ children }) {
  const { admin, loading } = useAuth();
  if (loading) return <PageLoader message="Checking session…" />;
  if (!admin)  return <Navigate to="/admin/login" replace />;
  return children;
}

function Root() {
  const { admin, loading } = useAuth();
  if (loading) return <PageLoader />;
  return <Navigate to={admin ? '/admin/dashboard' : '/kiosk'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 4000, style: { fontSize:'14px' } }} />
        <Routes>
          <Route path="/" element={<Root />} />

          {/* Module 5: Admin */}
          <Route path="/admin/login"      element={<LoginPage />} />
          <Route path="/admin/dashboard"  element={<RequireAdmin><DashboardPage /></RequireAdmin>} />
          <Route path="/admin/elections"  element={<RequireAdmin><ElectionsPage /></RequireAdmin>} />
          <Route path="/admin/elections/:id" element={<RequireAdmin><ElectionDetailPage /></RequireAdmin>} />
          <Route path="/admin/results"    element={<RequireAdmin><ResultsPage /></RequireAdmin>} />
          <Route path="/admin/logs"       element={<RequireAdmin><LogsPage /></RequireAdmin>} />

          {/* Module 1: Registration (inside admin layout) */}
          <Route path="/admin/registration" element={
            <RequireAdmin>
              <AdminLayout><RegistrationPage /></AdminLayout>
            </RequireAdmin>
          } />

          {/* Module 2 + 3: Voter kiosk */}
          <Route path="/kiosk" element={<KioskPage />} />

          {/* Module 6: Public results */}
          <Route path="/results/:election_id" element={<PublicResultsPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
