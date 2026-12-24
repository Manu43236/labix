import { useQuery } from '@tanstack/react-query';
import { api, unwrapPaged } from '../../lib/api';
import { dateTime, titleCase } from '../../lib/fmt';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  createdAt: string;
  user?: { name: string; role: string } | null;
}

export function AuditPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['audit'],
    queryFn: () => unwrapPaged<AuditRow>(api.get('/audit', { params: { limit: 100 } })),
  });

  const columns: Column<AuditRow>[] = [
    { key: 'action', header: 'Action', primary: true, render: (r) => <span className="lx-badge lx-badge-teal">{titleCase(r.action)}</span> },
    { key: 'entity', header: 'Entity', render: (r) => r.entity },
    { key: 'user', header: 'By', render: (r) => (r.user ? `${r.user.name} (${titleCase(r.user.role)})` : 'System') },
    { key: 'when', header: 'When', render: (r) => dateTime(r.createdAt) },
  ];

  return (
    <>
      <PageHeader title="Audit Trail" subtitle="Every significant action, logged" />
      {isLoading ? (
        <Loader />
      ) : (
        <DataView columns={columns} rows={data?.items ?? []} rowKey={(r) => r.id} empty={{ icon: 'bi-shield-check', title: 'No activity logged yet' }} />
      )}
    </>
  );
}
