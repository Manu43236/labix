import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { date, rupees } from '../../lib/fmt';
import type { Invoice, Patient } from '../../domain/types';
import { useServerPaged } from '../../lib/useServerPaged';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';
import { NewInvoiceModal } from './NewInvoiceModal';
import { InvoiceDetail } from './InvoiceDetail';

const FILTERS = ['', 'UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'] as const;

// A Visit is any order/entry. It becomes an Invoice once its invoice number is
// minted on the first payment. This screen lists every visit so unpaid ones
// (which have no invoice yet) stay findable.
export function VisitsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('');
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<Invoice | null>(null);
  const [initialPatient, setInitialPatient] = useState<Patient | null>(null);

  // Opened from the patient drawer → auto-open a prefilled New Visit.
  useEffect(() => {
    const p = (location.state as { newInvoiceFor?: Patient } | null)?.newInvoiceFor;
    if (p) {
      setInitialPatient(p);
      setShowForm(true);
      navigate('/visits', { replace: true, state: null });
    }
  }, [location.state, navigate]);

  const list = useServerPaged<Invoice>(['visits'], '/invoices', { search, status });

  const renderStatus = (i: Invoice) => {
    if (i.status === 'CANCELLED') return <InvoiceStatusBadge status="CANCELLED" />;
    if (!i.number) return <span className="lx-badge lx-badge-muted">No invoice</span>;
    return <InvoiceStatusBadge status={i.status} />;
  };

  const columns: Column<Invoice>[] = [
    { key: 'visit', header: 'Visit', primary: true, render: (i) => <strong style={{ color: 'var(--lx-navy)' }}>{i.visitNumber ?? '—'}</strong> },
    { key: 'patient', header: 'Patient', render: (i) => <>{i.patient.name}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.patient.mobile}</div></> },
    { key: 'tests', header: 'Tests', render: (i) => i._count?.items ?? i.items?.length ?? 0 },
    { key: 'invoice', header: 'Invoice', render: (i) => i.number ?? <span className="text-muted">pending payment</span> },
    { key: 'total', header: 'Total', render: (i) => rupees(i.total) },
    { key: 'date', header: 'Date', render: (i) => date(i.createdAt) },
    { key: 'status', header: 'Status', render: renderStatus },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader
              title="Visits"
              subtitle="Every order/entry — an invoice number is generated on first payment"
              actions={
                <Button onClick={() => setShowForm(true)}>
                  <i className="bi bi-clipboard2-pulse me-1" /> New Visit
                </Button>
              }
            />
            <ListToolbar
              search={search}
              onSearch={setSearch}
              placeholder="Search visit, invoice or patient…"
              pagination={<Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} />}
            >
              <div className="lx-segment">
                {FILTERS.map((f) => (
                  <button key={f || 'all'} className={status === f ? 'active' : ''} onClick={() => setStatus(f)}>
                    {f ? f.charAt(0) + f.slice(1).toLowerCase() : 'All'}
                  </button>
                ))}
              </div>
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
            empty={{ icon: 'bi-clipboard2-pulse', title: 'No visits yet', hint: 'Register a patient and start a visit.' }}
          />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={900}
        icon="bi-clipboard2-pulse"
        title={detail ? `Visit ${detail.visitNumber ?? ''}` : ''}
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
