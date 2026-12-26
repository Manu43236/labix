import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Patient } from '../../domain/types';
import { Button } from 'react-bootstrap';
import { api, unwrapPaged } from '../../lib/api';
import { date, rupees } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { Drawer } from '../../components/ui/Drawer';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';
import { NewInvoiceModal } from './NewInvoiceModal';
import { InvoiceDetail } from './InvoiceDetail';

const FILTERS = ['', 'UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'] as const;

export function InvoicesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('');
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<Invoice | null>(null);
  const [initialPatient, setInitialPatient] = useState<Patient | null>(null);

  // Opened from the patient list → auto-open a prefilled New Invoice.
  useEffect(() => {
    const p = (location.state as { newInvoiceFor?: Patient } | null)?.newInvoiceFor;
    if (p) {
      setInitialPatient(p);
      setShowForm(true);
      navigate('/invoices', { replace: true, state: null });
    }
  }, [location.state, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', search, status],
    queryFn: () => unwrapPaged<Invoice>(api.get('/invoices', { params: { search, status, limit: 50 } })),
    placeholderData: keepPreviousData,
  });

  const columns: Column<Invoice>[] = [
    { key: 'number', header: 'Invoice', primary: true, render: (i) => <strong style={{ color: 'var(--lx-navy)' }}>{i.number}</strong> },
    { key: 'patient', header: 'Patient', render: (i) => <>{i.patient.name}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.patient.mobile}</div></> },
    { key: 'tests', header: 'Tests', render: (i) => i._count?.items ?? i.items?.length ?? 0 },
    { key: 'total', header: 'Total', render: (i) => rupees(i.total) },
    { key: 'paid', header: 'Paid', render: (i) => <span style={{ color: i.paid >= i.total ? 'var(--lx-success)' : 'var(--lx-text)' }}>{rupees(i.paid)}</span> },
    { key: 'date', header: 'Date', render: (i) => date(i.createdAt) },
    { key: 'status', header: 'Status', render: (i) => <InvoiceStatusBadge status={i.status} /> },
  ];

  return (
    <>
      <PageHeader
        title="Invoices"
        subtitle="Billing and partial payments"
        actions={
          <Button onClick={() => setShowForm(true)}>
            <i className="bi bi-plus-lg me-1" /> New Invoice
          </Button>
        }
      />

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
        <DataView
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(i) => i.id}
          onRowClick={(i) => setDetail(i)}
          empty={{ icon: 'bi-receipt', title: 'No invoices yet', hint: 'Create your first invoice.' }}
        />
      )}

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={900}
        icon="bi-receipt"
        title={detail ? `Invoice ${detail.number}` : ''}
      >
        {detail && <InvoiceDetail id={detail.id} />}
      </Drawer>

      <NewInvoiceModal
        show={showForm}
        initialPatient={initialPatient}
        onClose={() => { setShowForm(false); setInitialPatient(null); }}
        onCreated={(inv) => navigate(`/invoices/${inv.id}`)}
      />
    </>
  );
}
