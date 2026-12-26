import { useState } from 'react';
import { dateTime, titleCase } from '../../lib/fmt';
import { useServerPaged } from '../../lib/useServerPaged';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  createdAt: string;
  user?: { name: string; role: string } | null;
}

export function AuditPage() {
  const [detail, setDetail] = useState<AuditRow | null>(null);
  const list = useServerPaged<AuditRow>(['audit'], '/audit', {}, 50);

  const columns: Column<AuditRow>[] = [
    { key: 'action', header: 'Action', primary: true, render: (r) => <span className="lx-badge lx-badge-teal">{titleCase(r.action)}</span> },
    { key: 'entity', header: 'Entity', render: (r) => r.entity },
    { key: 'user', header: 'By', render: (r) => (r.user ? `${r.user.name} (${titleCase(r.user.role)})` : 'System') },
    { key: 'when', header: 'When', render: (r) => dateTime(r.createdAt) },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader title="Audit Trail" subtitle="Every significant action, logged" />
            <ListToolbar
              pagination={<Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} />}
            />
          </>
        }
      >
        {list.isLoading ? (
          <Loader />
        ) : (
          <DataView
            columns={columns}
            rows={list.items}
            rowKey={(r) => r.id}
            onRowClick={(r) => setDetail(r)}
            empty={{ icon: 'bi-shield-check', title: 'No activity logged yet' }}
          />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        icon="bi-shield-check"
        title={detail ? titleCase(detail.action) : ''}
      >
        {detail && (
          <DetailGrid>
            <DetailField label="Action">{titleCase(detail.action)}</DetailField>
            <DetailField label="Entity">{detail.entity}</DetailField>
            <DetailField label="Entity ID" span>{detail.entityId || '—'}</DetailField>
            <DetailField label="By">{detail.user ? `${detail.user.name} (${titleCase(detail.user.role)})` : 'System'}</DetailField>
            <DetailField label="When">{dateTime(detail.createdAt)}</DetailField>
          </DetailGrid>
        )}
      </Drawer>
    </>
  );
}
