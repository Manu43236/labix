import type { Role } from '../../domain/types';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  roles: Role[];
  section: string;
}

const ALL_TENANT: Role[] = ['ADMIN', 'RECEPTIONIST', 'COLLECTOR', 'TECHNICIAN', 'PATHOLOGIST'];

export const NAV: NavItem[] = [
  // Super Admin
  { to: '/', label: 'Overview', icon: 'bi-grid-1x2', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/tenants', label: 'Labs', icon: 'bi-building', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/library', label: 'Master Library', icon: 'bi-journal-medical', roles: ['SUPER_ADMIN'], section: 'Platform' },

  // Tenant dashboard
  { to: '/', label: 'Dashboard', icon: 'bi-grid-1x2', roles: ALL_TENANT, section: 'Lab' },

  // Front office
  { to: '/patients', label: 'Patients', icon: 'bi-people', roles: ['ADMIN', 'RECEPTIONIST'], section: 'Front Office' },
  { to: '/invoices', label: 'Invoices', icon: 'bi-receipt', roles: ['ADMIN', 'RECEPTIONIST'], section: 'Front Office' },

  // Lab workflow
  { to: '/collection', label: 'Collection', icon: 'bi-droplet-half', roles: ['ADMIN', 'COLLECTOR'], section: 'Workflow' },
  { to: '/results', label: 'Result Entry', icon: 'bi-clipboard-pulse', roles: ['ADMIN', 'TECHNICIAN'], section: 'Workflow' },
  { to: '/verify', label: 'Verification', icon: 'bi-patch-check', roles: ['ADMIN', 'PATHOLOGIST'], section: 'Workflow' },
  { to: '/reports', label: 'Reports', icon: 'bi-file-earmark-medical', roles: ALL_TENANT, section: 'Workflow' },

  // Admin
  { to: '/catalog', label: 'Test Catalog', icon: 'bi-list-check', roles: ['ADMIN'], section: 'Administration' },
  { to: '/staff', label: 'Staff & Roles', icon: 'bi-person-badge', roles: ['ADMIN'], section: 'Administration' },
  { to: '/audit', label: 'Audit Trail', icon: 'bi-shield-check', roles: ['SUPER_ADMIN', 'ADMIN'], section: 'Administration' },
];

export function navForRole(role: Role): NavItem[] {
  return NAV.filter((i) => i.roles.includes(role));
}
