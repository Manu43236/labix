import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { date, titleCase } from '../../lib/fmt';
import type { Tenant } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import type { StaffUser } from '../../domain/types';

export function TenantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['tenant', id],
    queryFn: () => unwrap<Tenant>(api.get(`/tenants/${id}`)),
    enabled: !!id,
  });

  const toggle = useMutation({
    mutationFn: (active: boolean) => unwrap(api.patch(`/tenants/${id}`, { active })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenant', id] });
      qc.invalidateQueries({ queryKey: ['tenants'] });
    },
  });

  if (isLoading || !data) return <Loader full />;

  const staffColumns: Column<StaffUser>[] = [
    { key: 'name', header: 'Name', primary: true, render: (u) => <strong>{u.name}</strong> },
    { key: 'role', header: 'Role', render: (u) => <span className="lx-badge lx-badge-teal">{titleCase(u.role)}</span> },
    { key: 'mobile', header: 'Mobile', render: (u) => u.mobile || '—' },
    {
      key: 'active',
      header: 'Status',
      render: (u) => (
        <span className={`lx-badge ${u.active ? 'lx-badge-success' : 'lx-badge-muted'}`}>
          {u.active ? 'Active' : 'Disabled'}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={data.name}
        subtitle={`Lab code ${data.code}`}
        actions={
          <>
            <Link to="/tenants" className="btn btn-light border">
              <i className="bi bi-arrow-left me-1" /> Back
            </Link>
            <Button
              variant={data.active ? 'outline-danger' : 'outline-primary'}
              onClick={() => toggle.mutate(!data.active)}
              disabled={toggle.isPending}
            >
              {data.active ? 'Disable Lab' : 'Enable Lab'}
            </Button>
          </>
        }
      />

      <div className="row g-3 mb-4">
        {[
          ['Phone', data.phone || '—'],
          ['City', data.city || '—'],
          ['Onboarded', date(data.createdAt)],
          ['Tests Enabled', String(data._count?.tenantTests ?? 0)],
        ].map(([label, value]) => (
          <div className="col-6 col-lg-3" key={label}>
            <div className="lx-card lx-card-pad">
              <div className="lx-stat-label">{label}</div>
              <div style={{ fontWeight: 700, color: 'var(--lx-navy)', marginTop: 4 }}>{value}</div>
            </div>
          </div>
        ))}
      </div>

      <h2 className="lx-page-title" style={{ fontSize: '1.15rem', marginBottom: '.75rem' }}>
        Staff ({data.users?.length ?? 0})
      </h2>
      <DataView
        columns={staffColumns}
        rows={data.users ?? []}
        rowKey={(u) => u.id}
        empty={{ icon: 'bi-person', title: 'No staff found' }}
      />
    </>
  );
}
