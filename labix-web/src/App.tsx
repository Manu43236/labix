import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { Loader } from './components/ui/Loader';
import { LoginPage } from './features/auth/LoginPage';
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

function RequireAuth({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader full />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export function App() {
  const { user, loading } = useAuth();

  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/r/:token" element={<PublicReportPage />} />

      {/* Protected shell */}
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/tenants" element={<TenantsPage />} />
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
        <Route path="/library" element={<MasterLibraryPage />} />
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
