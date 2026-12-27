import type { Role } from '../../domain/types';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  roles: Role[];
  section: string;
}

const ALL_TENANT: Role[] = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'COLLECTOR', 'TECHNICIAN', 'PATHOLOGIST'];

export const NAV: NavItem[] = [
  // Super Admin
  { to: '/', label: 'Overview', icon: 'bi-grid-1x2', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/tenants', label: 'Labs', icon: 'bi-building', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/library', label: 'Master Library', icon: 'bi-journal-medical', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/masters/units', label: 'Units', icon: 'bi-rulers', roles: ['SUPER_ADMIN'], section: 'Platform' },
  { to: '/masters/containers', label: 'Containers', icon: 'bi-eyedropper', roles: ['SUPER_ADMIN'], section: 'Platform' },

  // Tenant workspace (top-level)
  { to: '/', label: 'Dashboard', icon: 'bi-grid-1x2', roles: ALL_TENANT, section: 'Lab' },
  { to: '/patients', label: 'Patients', icon: 'bi-people', roles: ['ADMIN', 'MANAGER', 'RECEPTIONIST'], section: 'Lab' },
  // Visits = every order/entry (the Came-for-Test landing). An entry becomes an
  // Invoice only once its invoice number is minted on first payment.
  { to: '/visits', label: 'Visits', icon: 'bi-clipboard2-pulse', roles: ['ADMIN', 'MANAGER', 'RECEPTIONIST'], section: 'Lab' },
  { to: '/invoices', label: 'Invoices', icon: 'bi-receipt', roles: ['ADMIN', 'MANAGER', 'RECEPTIONIST'], section: 'Lab' },
  // One merged item for Collection → Result Entry → Verification → Reports.
  { to: '/lab-work', label: 'Lab Work', icon: 'bi-diagram-3', roles: ALL_TENANT, section: 'Lab' },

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
  COLLECTOR: '/lab-work',
  TECHNICIAN: '/lab-work',
  PATHOLOGIST: '/lab-work',
};

export const landingFor = (role: Role): string => LANDING[role] ?? '/';
