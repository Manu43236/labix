import type { Role } from '../../domain/types';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  roles: Role[];
  section: string;
}

const ALL_TENANT: Role[] = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'COLLECTOR', 'TECHNICIAN', 'PATHOLOGIST'];

// Role tabs per the RBAC spec. Lab Work is split into Collection / Results /
// Verify / Reports and shown per role; Visits folds into the Patients/Invoices
// flow (no longer a top-level tab, its routes still resolve for deep links).
export const NAV: NavItem[] = [
  // Super Admin
  { to: '/', label: 'Overview', icon: 'bi-grid-1x2', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/tenants', label: 'Labs', icon: 'bi-building', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/library', label: 'Master Library', icon: 'bi-journal-medical', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/masters/units', label: 'Units', icon: 'bi-rulers', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/masters/containers', label: 'Containers', icon: 'bi-eyedropper', roles: ['SUPER_ADMIN'], section: 'Platform' },

  // Tenant workspace — role tabs
  { to: '/', label: 'Dashboard', icon: 'bi-grid-1x2', roles: ALL_TENANT, section: 'Lab' },
  { to: '/patients', label: 'Patients', icon: 'bi-people', roles: ['ADMIN', 'MANAGER', 'RECEPTIONIST'], section: 'Lab' },
  { to: '/invoices', label: 'Invoices', icon: 'bi-receipt', roles: ['ADMIN', 'MANAGER', 'RECEPTIONIST'], section: 'Lab' },
  { to: '/collection', label: 'Collection', icon: 'bi-droplet-half', roles: ['ADMIN', 'MANAGER', 'COLLECTOR'], section: 'Lab' },
  { to: '/results', label: 'Results', icon: 'bi-clipboard-pulse', roles: ['ADMIN', 'MANAGER', 'TECHNICIAN'], section: 'Lab' },
  { to: '/verify', label: 'Verify', icon: 'bi-patch-check', roles: ['ADMIN', 'MANAGER', 'PATHOLOGIST'], section: 'Lab' },
  // Reports: Collector + Technician excluded (matches the API's REPORT_ROLES and spec).
  { to: '/reports', label: 'Reports', icon: 'bi-file-earmark-medical', roles: ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'PATHOLOGIST'], section: 'Lab' },

  // Administration
  { to: '/catalog', label: 'Test Catalog', icon: 'bi-list-check', roles: ['ADMIN'], section: 'Administration' },
  { to: '/masters/units', label: 'Units', icon: 'bi-rulers', roles: ['ADMIN'], section: 'Administration' },
  { to: '/masters/containers', label: 'Containers', icon: 'bi-eyedropper', roles: ['ADMIN'], section: 'Administration' },
  { to: '/staff', label: 'Staff & Roles', icon: 'bi-person-badge', roles: ['ADMIN'], section: 'Administration' },
  { to: '/audit', label: 'Audit Trail', icon: 'bi-shield-check', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'], section: 'Administration' },
];

export function navForRole(role: Role): NavItem[] {
  return NAV.filter((i) => i.roles.includes(role));
}

// Where each role lands right after login — their most useful page.
const LANDING: Record<Role, string> = {
  SUPER_ADMIN: '/',
  ADMIN: '/',
  MANAGER: '/',
  RECEPTIONIST: '/patients',
  COLLECTOR: '/collection',
  TECHNICIAN: '/results',
  PATHOLOGIST: '/verify',
};

export const landingFor = (role: Role): string => LANDING[role] ?? '/';
