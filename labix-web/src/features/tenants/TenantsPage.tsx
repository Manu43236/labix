import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { date } from '../../lib/fmt';
import type { Tenant } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { TenantFormModal } from './TenantFormModal';

export function TenantsPage() {
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['tenants'],
    queryFn: () => unwrap<Tenant[]>(api.get('/tenants')),
  });

  const columns: Column<Tenant>[] = [
    {
      key: 'name',
      header: 'Lab',
      primary: true,
      render: (t) => (
        <span style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>
          {t.name} <span className="lx-badge lx-badge-teal ms-1">{t.code}</span>
        </span>
      ),
    },
    { key: 'city', header: 'City', render: (t) => t.city || '—' },
    { key: 'users', header: 'Staff', render: (t) => t._count?.users ?? 0 },
    { key: 'patients', header: 'Patients', render: (t) => t._count?.patients ?? 0 },
    { key: 'created', header: 'Onboarded', render: (t) => date(t.createdAt) },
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
      <PageHeader
        title="Labs"
        subtitle="Onboard and manage diagnostic labs"
        actions={
          <Button onClick={() => setShowForm(true)}>
            <i className="bi bi-plus-lg me-1" /> New Lab
          </Button>
        }
      />
      {isLoading ? (
        <Loader />
      ) : (
        <DataView
          columns={columns}
          rows={data ?? []}
          rowKey={(t) => t.id}
          onRowClick={(t) => navigate(`/tenants/${t.id}`)}
          empty={{ icon: 'bi-building', title: 'No labs yet', hint: 'Onboard your first lab to get started.' }}
        />
      )}
      <TenantFormModal show={showForm} onClose={() => setShowForm(false)} />
    </>
  );
}
