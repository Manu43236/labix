import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { useAuth } from '../../auth/AuthContext';
import type { Role } from '../../domain/types';
import { api, unwrap, unwrapPaged } from '../../lib/api';
import { EmptyState } from '../../components/ui/EmptyState';
import { CollectionPage } from './CollectionPage';
import { ResultsPage } from './ResultsPage';
import { VerifyPage } from './VerifyPage';
import { ReportsListPage } from '../reports/ReportsListPage';

interface Stage {
  key: string;
  label: string;
  icon: string;
  roles: Role[];
  Component: ComponentType;
}

// Reports access mirrors the /reports endpoint roles (COLLECTOR excluded).
const REPORT_ROLES: Role[] = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'TECHNICIAN', 'PATHOLOGIST'];

// Flow order: Collection → Result Entry → Verification → Reports. Role access
// mirrors the previous per-item nav roles exactly, so nobody gains a stage.
const STAGES: Stage[] = [
  { key: 'collection', label: 'Collection', icon: 'bi-droplet-half', roles: ['ADMIN', 'MANAGER', 'COLLECTOR'], Component: CollectionPage },
  { key: 'results', label: 'Result Entry', icon: 'bi-clipboard-pulse', roles: ['ADMIN', 'MANAGER', 'TECHNICIAN'], Component: ResultsPage },
  { key: 'verify', label: 'Verification', icon: 'bi-patch-check', roles: ['ADMIN', 'MANAGER', 'PATHOLOGIST'], Component: VerifyPage },
  { key: 'reports', label: 'Reports', icon: 'bi-file-earmark-medical', roles: REPORT_ROLES, Component: ReportsListPage },
];

// Each role's default tab = their main stage.
const DEFAULT_STAGE: Record<Role, string> = {
  SUPER_ADMIN: 'reports',
  ADMIN: 'collection',
  MANAGER: 'collection',
  RECEPTIONIST: 'reports',
  COLLECTOR: 'collection',
  TECHNICIAN: 'results',
  PATHOLOGIST: 'verify',
};

// Each stage's own path (sidebar links here so highlighting is unambiguous).
const STAGE_PATH: Record<string, string> = {
  collection: '/collection',
  results: '/results',
  verify: '/verify',
  reports: '/reports',
};

export function LabWorkPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const role = (user?.role ?? 'RECEPTIONIST') as Role;

  const stages = STAGES.filter((s) => s.roles.includes(role));

  // Counts reuse the exact queries the stage screens use (shared cache keys);
  // only fetched for stages this role can see.
  const can = (key: string) => stages.some((s) => s.key === key);
  const collectionQ = useQuery({ queryKey: ['collection'], queryFn: () => unwrap<unknown[]>(api.get('/workflow/collection')), enabled: can('collection') });
  const worklistQ = useQuery({ queryKey: ['worklist'], queryFn: () => unwrap<unknown[]>(api.get('/workflow/worklist')), enabled: can('results') });
  const verifyQ = useQuery({ queryKey: ['verify-queue'], queryFn: () => unwrap<unknown[]>(api.get('/workflow/verify-queue')), enabled: can('verify') });
  // Reports badge shares the /reports filter so the count matches the list total.
  // Key prefixed 'reports' so list invalidations refresh it too.
  const reportsQ = useQuery({ queryKey: ['reports', 'count'], queryFn: () => unwrapPaged(api.get('/reports', { params: { page: 1, limit: 1 } })), enabled: can('reports') });

  const counts: Record<string, number | undefined> = {
    collection: collectionQ.data?.length,
    results: worklistQ.data?.length,
    verify: verifyQ.data?.length,
    reports: reportsQ.data?.total,
  };

  if (stages.length === 0) {
    return <EmptyState icon="bi-diagram-3" title="No lab work available" hint="Your role has no lab work stages." />;
  }

  // Active stage comes from the path (/collection, /results, …), then a legacy
  // ?tab=, then the role's default — always clamped to a stage this role can see.
  const byPath = Object.entries(STAGE_PATH).find(([, path]) => location.pathname === path)?.[0];
  const requested = byPath ?? params.get('tab') ?? undefined;
  const active = stages.find((s) => s.key === requested)?.key ?? (stages.find((s) => s.key === DEFAULT_STAGE[role])?.key ?? stages[0].key);
  const ActiveComponent = (stages.find((s) => s.key === active) ?? stages[0]).Component;

  return (
    <>
      <div className="lx-tabs" role="tablist" aria-label="Lab work stages">
        {stages.map((s) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={s.key === active}
            className={`lx-tab ${s.key === active ? 'active' : ''}`}
            onClick={() => navigate(STAGE_PATH[s.key] ?? `/lab-work?tab=${s.key}`)}
          >
            <i className={`bi ${s.icon}`} />
            {s.label}
            {counts[s.key] != null && <span className="lx-tab-count">{counts[s.key]}</span>}
          </button>
        ))}
      </div>
      <ActiveComponent />
    </>
  );
}
