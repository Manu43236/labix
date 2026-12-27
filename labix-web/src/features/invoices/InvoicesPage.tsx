import { useState } from 'react';
import { date, rupees } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { useServerPaged } from '../../lib/useServerPaged';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { MultiSelect } from '../../components/ui/MultiSelect';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';
import { InvoiceDetail } from './InvoiceDetail';

const STATUS_OPTIONS = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIAL', label: 'Partial' },
  { value: 'PAID', label: 'Paid' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

// Invoices = visits that have an invoice number (payment made), plus cancelled
// invoices. Unpaid visits with no invoice live on the Visits screen.
export function InvoicesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string[]>([]);
  const [detail, setDetail] = useState<Invoice | null>(null);

  const list = useServerPaged<Invoice>(['invoices'], '/invoices', { search, status: status.join(','), invoiced: 'true' });

  const columns: Column<Invoice>[] = [
    {
      key: 'number',
      header: 'Invoice',
      primary: true,
      render: (i) => (
        <>
          <strong style={{ color: 'var(--lx-navy)' }}>{i.number}</strong>
          {i.visitNumber && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.visitNumber}</div>}
        </>
      ),
    },
    { key: 'patient', header: 'Patient', render: (i) => <>{i.patient.name}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.patient.mobile}</div></> },
    { key: 'tests', header: 'Tests', render: (i) => i._count?.items ?? i.items?.length ?? 0 },
    { key: 'total', header: 'Total', render: (i) => rupees(i.total) },
    { key: 'paid', header: 'Paid', render: (i) => <span style={{ color: i.paid >= i.total ? 'var(--lx-success)' : 'var(--lx-text)' }}>{rupees(i.paid)}</span> },
    { key: 'date', header: 'Date', render: (i) => date(i.createdAt) },
    { key: 'status', header: 'Status', render: (i) => <InvoiceStatusBadge status={i.status} /> },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader title="Invoices" subtitle="Billed visits and partial payments" />
            <ListToolbar
              search={search}
              onSearch={setSearch}
              placeholder="Search invoice or patient…"
              pagination={<Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} />}
            >
              <MultiSelect
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
                allLabel="All statuses"
                noun="statuses"
              />
            </ListToolbar>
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
            empty={{ icon: 'bi-receipt', title: 'No invoices yet', hint: 'Invoices appear once a visit takes its first payment.' }}
          />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={900}
        icon="bi-receipt"
        title={detail ? (detail.number ? `Invoice ${detail.number}` : `Visit ${detail.visitNumber ?? ''}`) : ''}
      >
        {detail && <InvoiceDetail id={detail.id} />}
      </Drawer>
    </>
  );
}
