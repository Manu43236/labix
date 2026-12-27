import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { Drawer } from '../../components/ui/Drawer';

export interface ItemTarget {
  id: string;
  label: string; // test name, for the drawer title/body
}

const COMMON_SAMPLE_TYPES = ['BLOOD', 'SERUM', 'PLASMA', 'URINE', 'STOOL', 'SWAB', 'SEMEN', 'SPUTUM', 'CSF', 'OTHER'];
const sampleLabel = (s: string) => s.split('_').join(' ');
const normType = (s: string) => s.trim().toUpperCase().replace(/\s+/g, '_');

// Every queue/list/badge that a sample add or send-back can move. Invalidated
// together so the collection queue, worklists and report counts all refresh.
function invalidateWorkflow(qc: ReturnType<typeof useQueryClient>) {
  for (const key of [['collection'], ['worklist'], ['verify-queue'], ['reports'], ['invoices'], ['visits'], ['invoice']]) {
    qc.invalidateQueries({ queryKey: key });
  }
}

// Add one or more extra samples to a test — at collection time or afterwards.
// If the test had already moved on, the server reopens it to Collection so the
// new sample can be collected (results are preserved).
export function AddSampleDrawer({ target, onClose, onDone }: { target: ItemTarget | null; onClose: () => void; onDone?: () => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [staged, setStaged] = useState<string[]>([]);
  const [newType, setNewType] = useState('');
  const [reason, setReason] = useState('');

  const close = () => { setStaged([]); setNewType(''); setReason(''); setError(''); onClose(); };

  const stage = () => {
    const t = normType(newType);
    if (!t) return;
    setStaged((s) => (s.includes(t) ? s : [...s, t]));
    setNewType('');
  };

  const mutation = useMutation({
    mutationFn: () => unwrap(api.post(`/workflow/items/${target!.id}/samples`, { sampleTypes: staged, reason: reason || undefined })),
    onSuccess: () => { invalidateWorkflow(qc); onDone?.(); close(); },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open={!!target}
      onClose={close}
      width={460}
      icon="bi-droplet-half"
      title={target ? `Add sample · ${target.label}` : ''}
      footer={
        <>
          <Button variant="light" className="border" onClick={close}>Cancel</Button>
          <Button disabled={staged.length === 0 || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
            {mutation.isPending ? 'Adding…' : `Add ${staged.length || ''} sample${staged.length === 1 ? '' : 's'}`.trim()}
          </Button>
        </>
      }
    >
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      <p className="lx-page-sub">
        Add a sample collected beyond the predefined set (e.g. a second urine, or a missed one).
        If the test already left Collection it is reopened so the new sample can be collected.
      </p>
      <Form.Label>Sample type</Form.Label>
      <div className="d-flex gap-2">
        <input
          list="lx-add-sample-types"
          className="form-control form-control-sm"
          placeholder="Type or pick a sample type"
          value={newType}
          onChange={(e) => setNewType(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); stage(); } }}
        />
        <Button size="sm" variant="outline-primary" style={{ whiteSpace: 'nowrap' }} onClick={stage} disabled={!newType.trim()}>
          <i className="bi bi-plus-lg me-1" /> Add type
        </Button>
      </div>
      <datalist id="lx-add-sample-types">
        {COMMON_SAMPLE_TYPES.map((t) => <option key={t} value={sampleLabel(t)} />)}
      </datalist>
      {staged.length > 0 && (
        <div className="mt-2 d-flex gap-2 flex-wrap">
          {staged.map((t) => (
            <span key={t} className="lx-badge lx-badge-info">
              {sampleLabel(t)}
              <button type="button" className="btn-close btn-close-sm ms-2" style={{ fontSize: '.5rem' }} aria-label={`Remove ${sampleLabel(t)}`} onClick={() => setStaged((s) => s.filter((x) => x !== t))} />
            </span>
          ))}
        </div>
      )}
      <Form.Label className="mt-3">Reason <span className="text-muted">(optional)</span></Form.Label>
      <Form.Control as="textarea" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. second urine after an hour" />
    </Drawer>
  );
}

// Send a test back to Collection (sample rejected / re-draw needed) without
// losing entered results or existing samples.
export function SendBackDrawer({ target, onClose, onDone }: { target: ItemTarget | null; onClose: () => void; onDone?: () => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');

  const close = () => { setReason(''); setError(''); onClose(); };

  const mutation = useMutation({
    mutationFn: () => unwrap(api.post(`/workflow/items/${target!.id}/send-back`, { reason })),
    onSuccess: () => { invalidateWorkflow(qc); onDone?.(); close(); },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open={!!target}
      onClose={close}
      width={440}
      icon="bi-arrow-counterclockwise"
      title={target ? `Send back · ${target.label}` : ''}
      footer={
        <>
          <Button variant="light" className="border" onClick={close}>Cancel</Button>
          <Button variant="outline-danger" disabled={reason.trim().length < 2 || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
            {mutation.isPending ? 'Sending…' : 'Send to Collection'}
          </Button>
        </>
      }
    >
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      <p className="lx-page-sub">
        This returns the test to the Collection queue. Entered results and existing samples are kept;
        verification and the report reopen until it is collected and resulted again.
      </p>
      <Form.Label>Reason</Form.Label>
      <Form.Control as="textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. sample haemolysed — re-draw required" autoFocus />
    </Drawer>
  );
}
