import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, unwrap } from '../../lib/api';
import { rupees } from '../../lib/fmt';
import type { PlatformOverview } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatCard } from '../../components/ui/StatCard';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';

type Row = PlatformOverview['tenants'][number];

export function PlatformDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['platform'],
    queryFn: () => unwrap<PlatformOverview>(api.get('/analytics/platform')),
  });

  if (isLoading || !data) return <Loader full />;

  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: 'Lab',
      primary: true,
      render: (t) => (
        <Link to={`/tenants/${t.id}`} style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>
          {t.name} <span className="lx-badge lx-badge-teal ms-1">{t.code}</span>
        </Link>
      ),
    },
    { key: 'patients', header: 'Patients', render: (t) => t._count.patients },
    { key: 'invoices', header: 'Invoices', render: (t) => t._count.invoices },
    {
      key: 'active',
      header: 'Status',
      render: (t) => (
        <span className={`lx-badge ${t.active ? 'lx-badge-success' : 'lx-badge-muted'}`}>
          {t.active ? 'Active' : 'Disabled'}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Platform Overview" subtitle="All labs on LABIX" />

      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <StatCard label="Active Labs" value={`${data.kpis.activeTenants}/${data.kpis.tenants}`} icon="bi-building" accent="var(--lx-teal)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Patients" value={data.kpis.patients} icon="bi-people" accent="var(--lx-cyan)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Invoices" value={data.kpis.invoices} icon="bi-receipt" accent="var(--lx-green)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Collected" value={rupees(data.kpis.collected)} icon="bi-cash-stack" accent="var(--lx-navy)" />
        </div>
      </div>

      <h2 className="lx-page-title" style={{ fontSize: '1.15rem', marginBottom: '.75rem' }}>
        Labs
      </h2>
      <DataView
        columns={columns}
        rows={data.tenants}
        rowKey={(t) => t.id}
        empty={{ icon: 'bi-building', title: 'No labs onboarded yet', hint: 'Create your first lab from the Labs page.' }}
      />
    </>
  );
}
