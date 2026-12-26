import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, unwrapPaged } from '../../lib/api';
import { date, rupees } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';
import { InvoiceDetail } from './InvoiceDetail';

const FILTERS = ['', 'UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'] as const;

// Invoices = visits that have an invoice number (payment made), plus cancelled
// invoices. Unpaid visits with no invoice live on the Visits screen. Creation
// happens there too (an entry becomes an invoice on first payment).
export function InvoicesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [detail, setDetail] = useState<Invoice | null>(null);

  useEffect(() => { setPage(1); }, [search, status, pageSize]);

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', search, status, page, pageSize],
    queryFn: () =>
      unwrapPaged<Invoice>(api.get('/invoices', { params: { search, status, page, limit: pageSize, invoiced: 'true' } })),
    placeholderData: keepPreviousData,
  });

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
      <PageHeader title="Invoices" subtitle="Billed visits and partial payments" />

      <ListToolbar search={search} onSearch={setSearch} placeholder="Search invoice or patient…">
        <div className="lx-segment">
          {FILTERS.map((f) => (
            <button key={f || 'all'} className={status === f ? 'active' : ''} onClick={() => setStatus(f)}>
              {f ? f.charAt(0) + f.slice(1).toLowerCase() : 'All'}
            </button>
          ))}
        </div>
      </ListToolbar>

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
            rowKey={(i) => i.id}
            onRowClick={(i) => setDetail(i)}
            empty={{ icon: 'bi-receipt', title: 'No invoices yet', hint: 'Invoices appear once a visit takes its first payment.' }}
          />
        </>
      )}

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
