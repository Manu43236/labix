import { useState } from 'react';
import { date } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { useServerPaged } from '../../lib/useServerPaged';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';
import { ReportDetail } from './ReportDetail';

// A report exists once a test is verified — including unpaid visits that have no
// invoice yet. The /reports endpoint lists exactly those (payment-independent).
export function ReportsListPage() {
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState<Invoice | null>(null);

  const list = useServerPaged<Invoice>(['reports'], '/reports', { search });

  const columns: Column<Invoice>[] = [
    { key: 'report', header: 'Report', primary: true, render: (i) => <strong style={{ color: 'var(--lx-navy)' }}>{i.reportNumber ?? i.visitNumber ?? '—'}</strong> },
    { key: 'patient', header: 'Patient', render: (i) => <>{i.patient.name}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.patient.mobile}</div></> },
    { key: 'invoice', header: 'Invoice', render: (i) => i.number ?? <span className="text-muted">no invoice</span> },
    { key: 'date', header: 'Date', render: (i) => date(i.createdAt) },
    { key: 'status', header: 'Payment', render: (i) => <InvoiceStatusBadge status={i.status} /> },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader title="Reports" subtitle="View and print patient reports" />
            <ListToolbar
              search={search}
              onSearch={setSearch}
              placeholder="Search report, invoice or patient…"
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
            rowKey={(i) => i.id}
            onRowClick={(i) => setDetail(i)}
            empty={{ icon: 'bi-file-earmark-medical', title: 'No reports yet', hint: 'Reports appear once a test is verified.' }}
          />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={940}
        icon="bi-file-earmark-medical"
        title={detail ? `Report · ${detail.reportNumber ?? detail.visitNumber ?? ''}` : ''}
      >
        {detail && <ReportDetail invoiceId={detail.id} />}
      </Drawer>
    </>
  );
}
