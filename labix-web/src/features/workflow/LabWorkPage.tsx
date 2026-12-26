import { useSearchParams } from 'react-router-dom';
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

const ALL_TENANT: Role[] = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'COLLECTOR', 'TECHNICIAN', 'PATHOLOGIST'];

// Flow order: Collection → Result Entry → Verification → Reports. Role access
// mirrors the previous per-item nav roles exactly, so nobody gains a stage.
const STAGES: Stage[] = [
  { key: 'collection', label: 'Collection', icon: 'bi-droplet-half', roles: ['ADMIN', 'MANAGER', 'COLLECTOR'], Component: CollectionPage },
  { key: 'results', label: 'Result Entry', icon: 'bi-clipboard-pulse', roles: ['ADMIN', 'MANAGER', 'TECHNICIAN'], Component: ResultsPage },
  { key: 'verify', label: 'Verification', icon: 'bi-patch-check', roles: ['ADMIN', 'MANAGER', 'PATHOLOGIST'], Component: VerifyPage },
  { key: 'reports', label: 'Reports', icon: 'bi-file-earmark-medical', roles: ALL_TENANT, Component: ReportsListPage },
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

export function LabWorkPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const role = (user?.role ?? 'RECEPTIONIST') as Role;

  const stages = STAGES.filter((s) => s.roles.includes(role));

  // Counts reuse the exact queries the stage screens use (shared cache keys);
  // only fetched for stages this role can see.
  const can = (key: string) => stages.some((s) => s.key === key);
  const collectionQ = useQuery({ queryKey: ['collection'], queryFn: () => unwrap<unknown[]>(api.get('/workflow/collection')), enabled: can('collection') });
  const worklistQ = useQuery({ queryKey: ['worklist'], queryFn: () => unwrap<unknown[]>(api.get('/workflow/worklist')), enabled: can('results') });
  const verifyQ = useQuery({ queryKey: ['verify-queue'], queryFn: () => unwrap<unknown[]>(api.get('/workflow/verify-queue')), enabled: can('verify') });
  const reportsQ = useQuery({ queryKey: ['report-invoices', '', 1, 25], queryFn: () => unwrapPaged(api.get('/invoices', { params: { search: '', page: 1, limit: 25, invoiced: 'true' } })), enabled: can('reports') });

  const counts: Record<string, number | undefined> = {
    collection: collectionQ.data?.length,
    results: worklistQ.data?.length,
    verify: verifyQ.data?.length,
    reports: reportsQ.data?.total,
  };

  if (stages.length === 0) {
    return <EmptyState icon="bi-diagram-3" title="No lab work available" hint="Your role has no lab work stages." />;
  }

  const requested = params.get('tab');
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
            onClick={() => setParams({ tab: s.key }, { replace: true })}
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
