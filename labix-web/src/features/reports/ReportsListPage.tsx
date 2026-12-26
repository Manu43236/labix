import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, unwrapPaged } from '../../lib/api';
import { date } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { Drawer } from '../../components/ui/Drawer';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';
import { ReportDetail } from './ReportDetail';

export function ReportsListPage() {
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState<Invoice | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['report-invoices', search],
    queryFn: () => unwrapPaged<Invoice>(api.get('/invoices', { params: { search, limit: 50 } })),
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
        <DataView
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(i) => i.id}
          onRowClick={(i) => setDetail(i)}
          empty={{ icon: 'bi-file-earmark-medical', title: 'No reports yet', hint: 'Reports appear after invoices are created.' }}
        />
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
