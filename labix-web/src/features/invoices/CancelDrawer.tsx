import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { rupees } from '../../lib/fmt';
import { Drawer } from '../../components/ui/Drawer';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

// Must match CANCEL_REASONS on the API (invoices/dto.ts).
const REASONS = [
  'Patient request',
  'Wrong test booked',
  'Duplicate entry',
  'Patient not fasting',
  'Sample not given',
  'Other',
].map((r) => ({ value: r, label: r }));

export interface CancelTarget {
  kind: 'invoice' | 'item';
  id: string; // invoice id (kind=invoice) or invoice-item id (kind=item)
  label: string; // "Invoice INV-00009" or the test name
  refundPaise: number; // preview; the API recomputes authoritatively
  flagged?: boolean; // a sample was already collected for this test/invoice
}

interface Props {
  target: CancelTarget | null;
  onClose: () => void;
  onDone: () => void; // invalidate caches / refresh the caller
}

// Drawer-based cancellation confirm (no browser dialogs). Reason is required;
// remarks optional; refund amount is shown when money was taken.
export function CancelDrawer({ target, onClose, onDone }: Props) {
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');

  const reset = () => { setReason(''); setRemarks(''); setError(''); };
  const close = () => { reset(); onClose(); };

  const mutation = useMutation({
    mutationFn: () => {
      const url = target!.kind === 'invoice' ? `/invoices/${target!.id}/cancel` : `/invoices/items/${target!.id}/cancel`;
      return unwrap(api.post(url, { reason, remarks: remarks || undefined }));
    },
    onSuccess: () => { onDone(); close(); },
    onError: (e) => setError(errMessage(e)),
  });

  // Noun reflects what is actually being cancelled: a single test, or the whole
  // order — which reads as "Visit" before an invoice exists, "Invoice" after.
  const noun = target?.kind === 'item' ? 'Test' : target?.label?.startsWith('Visit') ? 'Visit' : 'Invoice';
  const title = `Cancel ${noun}`;

  return (
    <Drawer
      open={!!target}
      onClose={close}
      width={460}
      icon="bi-x-octagon"
      title={title}
      footer={
        <>
          <Button variant="light" className="border" onClick={close}>Keep</Button>
          <Button
            variant="danger"
            disabled={!reason || mutation.isPending}
            onClick={() => { setError(''); mutation.mutate(); }}
          >
            {mutation.isPending ? 'Cancelling…' : `Cancel ${noun}`}
          </Button>
        </>
      }
    >
      {target && (
        <>
          {error && <Alert variant="danger" className="py-2">{error}</Alert>}

          <p className="lx-page-sub">
            Cancelling <strong>{target.label}</strong>. This excludes it from queues, reports and revenue.
          </p>

          {target.flagged && (
            <Alert variant="warning" className="py-2">
              <i className="bi bi-exclamation-triangle me-1" />
              A sample has already been collected. You can still cancel, but the collected sample may need disposal.
            </Alert>
          )}

          {target.refundPaise > 0 && (
            <div className="alert alert-light border py-2 d-flex justify-content-between">
              <span className="text-muted"><i className="bi bi-cash-stack me-1" /> Refund due to patient</span>
              <strong style={{ color: 'var(--lx-danger)' }}>{rupees(target.refundPaise)}</strong>
            </div>
          )}

          <Form.Label>Reason</Form.Label>
          <div className="mb-3">
            <SearchableSelect value={reason} onChange={setReason} options={REASONS} placeholder="Select a reason…" />
          </div>

          <Form.Label>Remarks <span className="text-muted">(optional)</span></Form.Label>
          <Form.Control
            as="textarea"
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={reason === 'Other' ? 'Please describe the reason' : 'Any additional note'}
          />
        </>
      )}
    </Drawer>
  );
}
