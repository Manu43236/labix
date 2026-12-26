import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, unwrapPaged } from '../../lib/api';
import { date } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';
import { ReportDetail } from './ReportDetail';

// Reports exist once there is an invoice (payment made), so this lists invoiced
// visits only.
export function ReportsListPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [detail, setDetail] = useState<Invoice | null>(null);

  useEffect(() => { setPage(1); }, [search, pageSize]);

  const { data, isLoading } = useQuery({
    queryKey: ['report-invoices', search, page, pageSize],
    queryFn: () => unwrapPaged<Invoice>(api.get('/invoices', { params: { search, page, limit: pageSize, invoiced: 'true' } })),
    placeholderData: keepPreviousData,
  });

  const columns: Column<Invoice>[] = [
    { key: 'number', header: 'Invoice', primary: true, render: (i) => <strong style={{ color: 'var(--lx-navy)' }}>{i.number}</strong> },
    { key: 'patient', header: 'Patient', render: (i) => <>{i.patient.name}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.patient.mobile}</div></> },
    { key: 'date', header: 'Date', render: (i) => date(i.createdAt) },
    { key: 'status', header: 'Payment', render: (i) => <InvoiceStatusBadge status={i.status} /> },
  ];

  return (
    <>
      <PageHeader title="Reports" subtitle="View and print patient reports" />
      <ListToolbar search={search} onSearch={setSearch} placeholder="Search invoice or patient…" />
      {isLoading ? (
        <Loader />
      ) : (
        <>
          <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onPage={setPage} onPageSize={setPageSize} />
          <DataView
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(i) => i.id}
            onRowClick={(i) => setDetail(i)}
            empty={{ icon: 'bi-file-earmark-medical', title: 'No reports yet', hint: 'Reports appear once a visit takes its first payment.' }}
          />
        </>
      )}

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={940}
        icon="bi-file-earmark-medical"
        title={detail ? `Report · ${detail.number}` : ''}
      >
        {detail && <ReportDetail invoiceId={detail.id} />}
      </Drawer>
    </>
  );
}
