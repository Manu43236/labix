import { useAuth } from '../../auth/AuthContext';
import { PlatformDashboard } from './PlatformDashboard';
import { TenantDashboard } from './TenantDashboard';

export function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === 'SUPER_ADMIN' ? <PlatformDashboard /> : <TenantDashboard />;
}
