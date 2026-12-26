import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { date, titleCase } from '../../lib/fmt';
import type { Tenant, StaffUser } from '../../domain/types';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';

// Lab detail body (fields, staff, enable/disable). Self-fetching so it can be
// reused by the route page and the list drawer.
export function TenantDetail({ id }: { id: string }) {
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

  if (isLoading || !data) return <Loader />;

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
      <div className="d-flex gap-2 flex-wrap mb-3">
        <Button
          size="sm"
          variant={data.active ? 'outline-danger' : 'outline-primary'}
          onClick={() => toggle.mutate(!data.active)}
          disabled={toggle.isPending}
        >
          {data.active ? 'Disable Lab' : 'Enable Lab'}
        </Button>
      </div>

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
