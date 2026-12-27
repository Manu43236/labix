import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Alert, Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { dateTime, rupees, toPaise, titleCase } from '../../lib/fmt';
import type { Invoice, InvoiceItem } from '../../domain/types';
import { useAuth, canCancel } from '../../auth/AuthContext';
import { Loader } from '../../components/ui/Loader';
import { InvoiceStatusBadge, WorkflowStatusBadge } from '../../components/ui/StatusBadge';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { Drawer } from '../../components/ui/Drawer';
import { CancelDrawer, CancelTarget } from './CancelDrawer';
import { AddSampleDrawer, SendBackDrawer, ItemTarget } from '../workflow/WorkflowActions';

const PAY_MODES = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
];

// Invoice detail body (billing, items, payments, report link + actions).
// Self-fetching so it can be reused by the route page and the list drawer.
export function InvoiceDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [showPay, setShowPay] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [addTarget, setAddTarget] = useState<ItemTarget | null>(null);
  const [backTarget, setBackTarget] = useState<ItemTarget | null>(null);

  const { data: inv, isLoading } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => unwrap<Invoice>(api.get(`/invoices/${id}`)),
    enabled: !!id,
  });

  const afterCancel = () => {
    qc.invalidateQueries({ queryKey: ['invoice', id] });
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['visits'] });
    qc.invalidateQueries({ queryKey: ['collection'] });
    qc.invalidateQueries({ queryKey: ['worklist'] });
    qc.invalidateQueries({ queryKey: ['verify-queue'] });
  };

  if (isLoading || !inv) return <Loader />;

  const balance = inv.total - inv.paid;
  const paid = inv.status === 'PAID';
  const cancelled = inv.status === 'CANCELLED';
  const reportUrl = inv.reportToken ? `${location.origin}/r/${inv.reportToken}` : '';

  const mayCancel = canCancel(user?.role);
  // Post-collection sample add / send-back — gated to the roles the API accepts
  // (so no dead buttons). Shown only for active, in-progress, non-verified tests.
  const role = user?.role;
  const canAddSample = !!(role && ['ADMIN', 'COLLECTOR', 'TECHNICIAN'].includes(role));
  const canSendBack = !!(role && ['ADMIN', 'MANAGER', 'TECHNICIAN', 'PATHOLOGIST'].includes(role));
  const inWorkflow = (s: string) => s !== 'PENDING' && s !== 'VERIFIED';
  const activeItems = inv.items.filter((it) => !it.cancelledAt);
  const hasVerified = activeItems.some((it) => it.status === 'VERIFIED');
  // Preview only — the API recomputes the authoritative refund.
  const itemRefund = (it: InvoiceItem) => Math.max(0, it.price - balance);

  const copyLink = async () => {
    await navigator.clipboard.writeText(reportUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const hasInvoice = !!inv.number;
  const cancelLabel = hasInvoice ? 'Cancel Invoice' : 'Cancel Visit';
  const cancelTargetLabel = hasInvoice ? `Invoice ${inv.number}` : `Visit ${inv.visitNumber ?? ''}`.trim();

  return (
    <>
      {/* Visit vs Invoice identity: a visit always has a visit number; the
          invoice number is minted only on first payment. */}
      <div className="lx-card lx-card-pad mb-3 d-flex gap-4 flex-wrap align-items-center">
        <div>
          <div className="lx-stat-label">Visit</div>
          <strong style={{ color: 'var(--lx-navy)' }}>{inv.visitNumber ?? '—'}</strong>
        </div>
        <div>
          <div className="lx-stat-label">Invoice</div>
          {hasInvoice ? (
            <strong style={{ color: 'var(--lx-navy)' }}>{inv.number}</strong>
          ) : (
            <span className="lx-badge lx-badge-muted">Not generated · pending payment</span>
          )}
        </div>
      </div>

      <div className="d-flex gap-2 flex-wrap mb-3">
        <Link to={`/reports/${inv.id}`} className="btn btn-sm btn-outline-primary">
          <i className="bi bi-file-earmark-medical me-1" /> Report
        </Link>
        {inv.status !== 'PAID' && !cancelled && (
          <Button size="sm" onClick={() => setShowPay(true)}>
            <i className="bi bi-cash-coin me-1" /> Add Payment
          </Button>
        )}
        {mayCancel && !cancelled && !hasVerified && (
          <Button
            size="sm"
            variant="outline-danger"
            onClick={() =>
              setCancelTarget({
                kind: 'invoice',
                id: inv.id,
                label: cancelTargetLabel,
                refundPaise: inv.paid,
                flagged: activeItems.some((it) => it.status !== 'PENDING'),
              })
            }
          >
            <i className="bi bi-x-octagon me-1" /> {cancelLabel}
          </Button>
        )}
        {mayCancel && !cancelled && hasVerified && (
          <span className="lx-page-sub align-self-center">
            <i className="bi bi-lock-fill text-warning me-1" /> A verified test locks this invoice from cancellation.
          </span>
        )}
      </div>

      {cancelled && (
        <Alert variant="secondary" className="py-2">
          <i className="bi bi-x-octagon me-1" />
          <strong>Cancelled</strong>
          {inv.cancelReason ? ` — ${inv.cancelReason}` : ''}
          {inv.cancelRemarks ? ` (${inv.cancelRemarks})` : ''}
          {inv.cancelledBy?.name ? ` · by ${inv.cancelledBy.name}` : ''}
          {inv.cancelledAt ? ` · ${dateTime(inv.cancelledAt)}` : ''}
        </Alert>
      )}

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
                <tr><th>Test</th><th>Stage</th><th className="text-end">Price</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {inv.items.map((it) => {
                  const itCancelled = !!it.cancelledAt;
                  return (
                    <tr key={it.id} style={itCancelled ? { opacity: 0.6 } : undefined}>
                      <td>
                        <strong style={itCancelled ? { textDecoration: 'line-through' } : undefined}>{it.testName}</strong>
                        {it.number && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{it.number}</div>}
                        {itCancelled && (
                          <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>
                            {it.cancelReason}
                            {it.cancelRemarks ? ` — ${it.cancelRemarks}` : ''}
                            {it.cancelledBy?.name ? ` · ${it.cancelledBy.name}` : ''}
                            {it.cancelledAt ? ` · ${dateTime(it.cancelledAt)}` : ''}
                            {it.refundAmount ? ` · refund ${rupees(it.refundAmount)}` : ''}
                          </div>
                        )}
                      </td>
                      <td>{itCancelled ? <span className="lx-badge lx-badge-muted">Cancelled</span> : <WorkflowStatusBadge status={it.status} />}</td>
                      <td className="text-end" style={itCancelled ? { textDecoration: 'line-through' } : undefined}>{rupees(it.price)}</td>
                      <td className="text-end">
                        {!cancelled && !itCancelled && inWorkflow(it.status) && canSendBack && (
                          <button
                            type="button"
                            className="lx-icon-btn"
                            title="Send back to collection"
                            aria-label={`Send ${it.testName} back to collection`}
                            onClick={() => setBackTarget({ id: it.id, label: it.testName })}
                          >
                            <i className="bi bi-arrow-counterclockwise" />
                          </button>
                        )}
                        {!cancelled && !itCancelled && inWorkflow(it.status) && canAddSample && (
                          <button
                            type="button"
                            className="lx-icon-btn"
                            title="Add a sample"
                            aria-label={`Add a sample to ${it.testName}`}
                            onClick={() => setAddTarget({ id: it.id, label: it.testName })}
                          >
                            <i className="bi bi-droplet-half" />
                          </button>
                        )}
                        {mayCancel && !cancelled && !itCancelled && it.status !== 'VERIFIED' && (
                          <button
                            type="button"
                            className="lx-icon-btn danger"
                            title="Cancel this test"
                            aria-label={`Cancel ${it.testName}`}
                            onClick={() =>
                              setCancelTarget({
                                kind: 'item',
                                id: it.id,
                                label: it.testName,
                                refundPaise: itemRefund(it),
                                flagged: it.status !== 'PENDING',
                              })
                            }
                          >
                            <i className="bi bi-x-circle" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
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
              <strong style={{ color: !cancelled && balance > 0 ? 'var(--lx-danger)' : 'var(--lx-success)' }}>
                {rupees(cancelled ? 0 : balance)}
              </strong>
            </div>
          </div>

          {/* Report link — unlocked only when fully paid */}
          <div className="lx-card lx-card-pad mb-3">
            <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>
              <i className="bi bi-link-45deg me-1" /> Report Link
            </h6>
            {cancelled ? (
              <p className="lx-page-sub mb-0">
                <i className="bi bi-x-octagon text-muted me-1" /> Report unavailable — this invoice is cancelled.
              </p>
            ) : paid && reportUrl ? (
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
              inv.payments.map((p) => {
                const refund = p.amount < 0;
                return (
                  <div key={p.id} className="d-flex justify-content-between py-1" style={{ fontSize: 'var(--lx-text-sm)' }}>
                    <span>
                      <span className={`lx-badge me-1 ${refund ? 'lx-badge-danger' : 'lx-badge-info'}`}>{refund ? 'Refund' : titleCase(p.mode)}</span>
                      <span className="text-muted">{dateTime(p.createdAt)}</span>
                    </span>
                    <strong style={refund ? { color: 'var(--lx-danger)' } : undefined}>
                      {refund ? `−${rupees(-p.amount)}` : rupees(p.amount)}
                    </strong>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <AddPaymentModal show={showPay} onClose={() => setShowPay(false)} invoiceId={inv.id} balance={balance} />
      <CancelDrawer target={cancelTarget} onClose={() => setCancelTarget(null)} onDone={afterCancel} />
      <AddSampleDrawer target={addTarget} onClose={() => setAddTarget(null)} onDone={afterCancel} />
      <SendBackDrawer target={backTarget} onClose={() => setBackTarget(null)} onDone={afterCancel} />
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
      qc.invalidateQueries({ queryKey: ['visits'] });
      setAmount(''); setReference(''); setError('');
      onClose();
    },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open={show}
      onClose={onClose}
      width={440}
      icon="bi-cash-coin"
      title="Add Payment"
      footer={
        <>
          <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
          <Button disabled={!amount || Number(amount) <= 0 || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
            {mutation.isPending ? 'Saving…' : 'Record Payment'}
          </Button>
        </>
      }
    >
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
    </Drawer>
  );
}
