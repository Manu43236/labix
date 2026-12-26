import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, unwrapPaged } from '../../lib/api';
import { dateTime, titleCase } from '../../lib/fmt';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  useEffect(() => { setPage(1); }, [pageSize]);

  const { data, isLoading } = useQuery({
    queryKey: ['audit', page, pageSize],
    queryFn: () => unwrapPaged<AuditRow>(api.get('/audit', { params: { page, limit: pageSize } })),
    placeholderData: keepPreviousData,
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
        <>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={data?.total ?? 0}
            onPage={setPage}
            onPageSize={setPageSize}
          />
          <DataView
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(r) => r.id}
            onRowClick={(r) => setDetail(r)}
            empty={{ icon: 'bi-shield-check', title: 'No activity logged yet' }}
          />
        </>
      )}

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
