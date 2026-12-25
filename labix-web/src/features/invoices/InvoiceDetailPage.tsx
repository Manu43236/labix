import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { dateTime, rupees, toPaise, titleCase } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { InvoiceStatusBadge, WorkflowStatusBadge } from '../../components/ui/StatusBadge';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

const PAY_MODES = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
];

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [showPay, setShowPay] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: inv, isLoading } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => unwrap<Invoice>(api.get(`/invoices/${id}`)),
    enabled: !!id,
  });

  const cancel = useMutation({
    mutationFn: () => unwrap(api.post(`/invoices/${id}/cancel`)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoice', id] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
  });

  if (isLoading || !inv) return <Loader full />;

  const balance = inv.total - inv.paid;
  const paid = inv.status === 'PAID';
  const reportUrl = inv.reportToken ? `${location.origin}/r/${inv.reportToken}` : '';

  const copyLink = async () => {
    await navigator.clipboard.writeText(reportUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <PageHeader
        title={`Invoice ${inv.number}`}
        subtitle={`Raised ${dateTime(inv.createdAt)}${inv.createdBy ? ` · by ${inv.createdBy.name}` : ''}`}
        actions={
          <>
            <Button variant="light" className="border" onClick={() => navigate('/invoices')}>
              <i className="bi bi-arrow-left me-1" /> Back
            </Button>
            <Link to={`/reports/${inv.id}`} className="btn btn-outline-primary">
              <i className="bi bi-file-earmark-medical me-1" /> Report
            </Link>
            {inv.status !== 'PAID' && inv.status !== 'CANCELLED' && (
              <Button onClick={() => setShowPay(true)}>
                <i className="bi bi-cash-coin me-1" /> Add Payment
              </Button>
            )}
            {inv.paid === 0 && inv.status !== 'CANCELLED' && (
              <Button
                variant="outline-danger"
                onClick={() => {
                  if (confirm(`Cancel invoice ${inv.number}? This cannot be undone.`)) cancel.mutate();
                }}
                disabled={cancel.isPending}
              >
                <i className="bi bi-x-circle me-1" /> Cancel
              </Button>
            )}
          </>
        }
      />

      <div className="row g-3">
        <div className="col-12 col-lg-8">
          {/* Patient + items */}
          <div className="lx-card lx-card-pad mb-3">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <div className="lx-stat-label">Patient</div>
                <div style={{ fontWeight: 700, color: 'var(--lx-navy)', fontSize: '1.1rem' }}>{inv.patient.name}</div>
                <div className="text-muted" style={{ fontSize: 'var(--lx-text-sm)' }}>
                  {inv.patient.mobile}{inv.patient.gender ? ` · ${titleCase(inv.patient.gender)}` : ''}{inv.patient.age ? ` · ${inv.patient.age} yrs` : ''}
                </div>
              </div>
              <InvoiceStatusBadge status={inv.status} />
            </div>
          </div>

          <div className="lx-card" style={{ overflow: 'hidden' }}>
            <table className="lx-table">
              <thead>
                <tr><th>Test</th><th>Stage</th><th className="text-end">Price</th></tr>
              </thead>
              <tbody>
                {inv.items.map((it) => (
                  <tr key={it.id}>
                    <td><strong>{it.testName}</strong></td>
                    <td><WorkflowStatusBadge status={it.status} /></td>
                    <td className="text-end">{rupees(it.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Billing summary */}
        <div className="col-12 col-lg-4">
          <div className="lx-card lx-card-pad mb-3">
            <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>Billing</h6>
            <div className="d-flex justify-content-between py-1"><span className="text-muted">Subtotal</span><span>{rupees(inv.subtotal)}</span></div>
            <div className="d-flex justify-content-between py-1"><span className="text-muted">Discount</span><span>−{rupees(inv.discount)}</span></div>
            <div className="d-flex justify-content-between py-1"><strong>Total</strong><strong>{rupees(inv.total)}</strong></div>
            <hr className="my-2" />
            <div className="d-flex justify-content-between py-1"><span className="text-muted">Paid</span><span style={{ color: 'var(--lx-success)' }}>{rupees(inv.paid)}</span></div>
            <div className="d-flex justify-content-between py-1">
              <strong>Balance</strong>
              <strong style={{ color: balance > 0 ? 'var(--lx-danger)' : 'var(--lx-success)' }}>{rupees(balance)}</strong>
            </div>
          </div>

          {/* Report link — unlocked only when fully paid */}
          <div className="lx-card lx-card-pad mb-3">
            <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>
              <i className="bi bi-link-45deg me-1" /> Report Link
            </h6>
            {paid && reportUrl ? (
              <>
                <p className="lx-page-sub mb-2">
                  <i className="bi bi-unlock-fill text-success me-1" /> Unlocked — invoice fully paid.
                </p>
                <Form.Control readOnly value={reportUrl} className="mb-2" style={{ fontSize: 'var(--lx-text-xs)' }} />
                <div className="d-flex gap-2">
                  <Button size="sm" variant="outline-primary" onClick={copyLink}>
                    <i className={`bi ${copied ? 'bi-check2' : 'bi-clipboard'} me-1`} />{copied ? 'Copied' : 'Copy'}
                  </Button>
                  {/* WhatsApp: placeholder only — not wired yet */}
                  <Button size="sm" variant="light" className="border text-muted" disabled title="WhatsApp sending coming soon">
                    <i className="bi bi-whatsapp me-1" /> Send (soon)
                  </Button>
                </div>
              </>
            ) : (
              <p className="lx-page-sub mb-0">
                <i className="bi bi-lock-fill text-warning me-1" /> Locked. The shareable report link unlocks once the invoice is fully paid.
              </p>
            )}
          </div>

          {/* Payments history */}
          <div className="lx-card lx-card-pad">
            <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>Payments</h6>
            {inv.payments.length === 0 ? (
              <p className="lx-page-sub mb-0">No payments recorded.</p>
            ) : (
              inv.payments.map((p) => (
                <div key={p.id} className="d-flex justify-content-between py-1" style={{ fontSize: 'var(--lx-text-sm)' }}>
                  <span>
                    <span className="lx-badge lx-badge-info me-1">{titleCase(p.mode)}</span>
                    <span className="text-muted">{dateTime(p.createdAt)}</span>
                  </span>
                  <strong>{rupees(p.amount)}</strong>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <AddPaymentModal show={showPay} onClose={() => setShowPay(false)} invoiceId={inv.id} balance={balance} />
    </>
  );
}

function AddPaymentModal({ show, onClose, invoiceId, balance }: { show: boolean; onClose: () => void; invoiceId: string; balance: number }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('CASH');
  const [reference, setReference] = useState('');

  const mutation = useMutation({
    mutationFn: () => unwrap(api.post(`/invoices/${invoiceId}/payments`, { amount: toPaise(amount), mode, reference: reference || undefined })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoice', invoiceId] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setAmount(''); setReference(''); setError('');
      onClose();
    },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Modal show={show} onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.1rem' }}>Add Payment</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger" className="py-2">{error}</Alert>}
        <div className="alert alert-light border py-2 d-flex justify-content-between">
          <span className="text-muted">Balance due</span><strong>{rupees(balance)}</strong>
        </div>
        <Form.Label>Amount (₹)</Form.Label>
        <div className="d-flex gap-2 mb-3">
          <Form.Control type="number" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          <Button variant="outline-primary" style={{ whiteSpace: 'nowrap' }} onClick={() => setAmount(String(balance / 100))}>Full</Button>
        </div>
        <Form.Label>Mode</Form.Label>
        <div className="mb-3">
          <SearchableSelect value={mode} onChange={setMode} options={PAY_MODES} />
        </div>
        <Form.Label>Reference <span className="text-muted">(optional)</span></Form.Label>
        <Form.Control value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / txn id" />
      </Modal.Body>
      <Modal.Footer>
        <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
        <Button disabled={!amount || Number(amount) <= 0 || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
          {mutation.isPending ? 'Saving…' : 'Record Payment'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
