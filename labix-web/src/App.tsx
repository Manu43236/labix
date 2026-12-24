import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import type { Role } from './domain/types';
import { AppShell } from './components/layout/AppShell';
import { Loader } from './components/ui/Loader';
import { LoginPage } from './features/auth/LoginPage';
import { SuperAdminLoginPage } from './features/auth/SuperAdminLoginPage';
import { PublicReportPage } from './features/reports/PublicReportPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { TenantsPage } from './features/tenants/TenantsPage';
import { TenantDetailPage } from './features/tenants/TenantDetailPage';
import { MasterLibraryPage } from './features/master-tests/MasterLibraryPage';
import { CatalogPage } from './features/master-tests/CatalogPage';
import { PatientsPage } from './features/patients/PatientsPage';
import { InvoicesPage } from './features/invoices/InvoicesPage';
import { InvoiceDetailPage } from './features/invoices/InvoiceDetailPage';
import { CollectionPage } from './features/workflow/CollectionPage';
import { ResultsPage } from './features/workflow/ResultsPage';
import { VerifyPage } from './features/workflow/VerifyPage';
import { ReportsListPage } from './features/reports/ReportsListPage';
import { ReportViewPage } from './features/reports/ReportViewPage';
import { StaffPage } from './features/staff/StaffPage';
import { AuditPage } from './features/audit/AuditPage';

// Guards a protected area. Unauthenticated users go to `loginPath`
// (tenant → /login, platform → /super-admin/login). Wrong role → home.
function Protected({ loginPath, roles, children }: { loginPath: string; roles?: Role[]; children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader full />;
  if (!user) return <Navigate to={loginPath} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export function App() {
  const { user, loading } = useAuth();

  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/super-admin/login" element={user ? <Navigate to="/" replace /> : <SuperAdminLoginPage />} />
      <Route path="/r/:token" element={<PublicReportPage />} />

      {/* Platform (Super Admin) — unauth redirects to the hidden platform login */}
      <Route
        element={
          <Protected loginPath="/super-admin/login" roles={['SUPER_ADMIN']}>
            <AppShell />
          </Protected>
        }
      >
        <Route path="/tenants" element={<TenantsPage />} />
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
        <Route path="/library" element={<MasterLibraryPage />} />
      </Route>

      {/* Tenant app — unauth redirects to the lab login */}
      <Route
        element={
          <Protected loginPath="/login">
            <AppShell />
          </Protected>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/patients" element={<PatientsPage />} />
        <Route path="/invoices" element={<InvoicesPage />} />
        <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        <Route path="/collection" element={<CollectionPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/reports" element={<ReportsListPage />} />
        <Route path="/reports/:invoiceId" element={<ReportViewPage />} />
        <Route path="/staff" element={<StaffPage />} />
        <Route path="/audit" element={<AuditPage />} />
      </Route>

      <Route path="*" element={loading ? <Loader full /> : <Navigate to="/" replace />} />
    </Routes>
  );
}
