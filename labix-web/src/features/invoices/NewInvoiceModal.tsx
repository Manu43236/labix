import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap, unwrapPaged } from '../../lib/api';
import { rupees, toPaise, rupeesPlain } from '../../lib/fmt';
import type { EnabledTest, Invoice, Patient } from '../../domain/types';
import { relationLabel } from '../../lib/relations';
import { PatientFormModal } from '../patients/PatientFormModal';
import { Drawer } from '../../components/ui/Drawer';

export function NewInvoiceModal({
  show,
  onClose,
  onCreated,
  initialPatient,
}: {
  show: boolean;
  onClose: () => void;
  onCreated: (inv: Invoice) => void;
  initialPatient?: Patient | null;
}) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [patient, setPatient] = useState<Patient | null>(initialPatient ?? null);

  // Preselect the patient when opened from the patient list.
  useEffect(() => {
    if (show && initialPatient) setPatient(initialPatient);
  }, [show, initialPatient]);
  const [patientSearch, setPatientSearch] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [selected, setSelected] = useState<EnabledTest[]>([]);
  const [testSearch, setTestSearch] = useState('');
  const [discount, setDiscount] = useState('0');

  const { data: patients } = useQuery({
    queryKey: ['patients', patientSearch],
    queryFn: () => unwrapPaged<Patient>(api.get('/patients', { params: { search: patientSearch, limit: 8 } })),
    enabled: show && !patient,
  });

  const { data: tests } = useQuery({
    queryKey: ['enabled-tests'],
    queryFn: () => unwrap<EnabledTest[]>(api.get('/master-tests/enabled')),
    enabled: show,
  });

  const filteredTests = useMemo(() => {
    const chosen = new Set(selected.map((s) => s.masterTestId));
    return (tests ?? [])
      .filter((t) => !chosen.has(t.masterTestId))
      .filter((t) => !testSearch || t.name.toLowerCase().includes(testSearch.toLowerCase()) || t.code.toLowerCase().includes(testSearch.toLowerCase()))
      .slice(0, 8);
  }, [tests, selected, testSearch]);

  const subtotal = selected.reduce((s, t) => s + t.price, 0);
  const total = Math.max(0, subtotal - toPaise(discount));

  const reset = () => {
    setPatient(null);
    setPatientSearch('');
    setSelected([]);
    setTestSearch('');
    setDiscount('0');
    setError('');
  };
  const close = () => {
    reset();
    onClose();
  };

  const mutation = useMutation({
    mutationFn: () =>
      unwrap<Invoice>(
        api.post('/invoices', {
          patientId: patient!.id,
          items: selected.map((t) => ({ masterTestId: t.masterTestId })),
          discount: toPaise(discount),
        }),
      ),
    onSuccess: (inv) => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['visits'] });
      onCreated(inv);
      close();
    },
    onError: (e) => setError(errMessage(e)),
  });

  const canSubmit = patient && selected.length > 0 && !mutation.isPending;

  return (
    <>
      <Drawer
        open={show}
        onClose={close}
        width={640}
        icon="bi-receipt"
        title="New Invoice"
        footer={
          <>
            <Button variant="light" className="border" onClick={close}>Cancel</Button>
            <Button disabled={!canSubmit} onClick={() => { setError(''); mutation.mutate(); }}>
              {mutation.isPending ? 'Creating…' : `Create Invoice · ${rupeesPlain(total)}`}
            </Button>
          </>
        }
      >
          {error && <Alert variant="danger" className="py-2">{error}</Alert>}

          {/* Patient */}
          <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>Patient</h6>
          {patient ? (
            <div className="lx-card lx-card-pad d-flex justify-content-between align-items-center mb-3">
              <div>
                <strong>{patient.name}</strong>
                <div className="text-muted" style={{ fontSize: 'var(--lx-text-sm)' }}>
                  {patient.mobile} · {patient.gender} · {patient.age} yrs
                </div>
              </div>
              <Button size="sm" variant="light" className="border" onClick={() => setPatient(null)}>Change</Button>
            </div>
          ) : (
            <div className="mb-3">
              <div className="d-flex gap-2 mb-2">
                <Form.Control placeholder="Search patient by name or mobile…" value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} />
                <Button variant="outline-primary" style={{ whiteSpace: 'nowrap' }} onClick={() => setShowRegister(true)}>
                  <i className="bi bi-person-plus me-1" /> New
                </Button>
              </div>
              {patientSearch && (patients?.items.length ?? 0) > 0 && (
                <div className="lx-card" style={{ overflow: 'hidden' }}>
                  {patients!.items.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="d-flex justify-content-between w-100 border-0 bg-transparent text-start px-3 py-2"
                      style={{ borderBottom: '1px solid var(--lx-border)' }}
                      onClick={() => setPatient(p)}
                    >
                      <span><strong>{p.name}</strong> <span className="lx-badge lx-badge-muted ms-1">{relationLabel(p.relation)}</span> <span className="text-muted">· {p.mobile}</span></span>
                      <span className="text-muted">{p.gender?.[0]} · {p.age} yrs</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tests */}
          <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }} className="mt-3">Tests</h6>
          <Form.Control placeholder="Search tests to add…" value={testSearch} onChange={(e) => setTestSearch(e.target.value)} className="mb-2" />
          {testSearch && filteredTests.length > 0 && (
            <div className="lx-card mb-2" style={{ overflow: 'hidden' }}>
              {filteredTests.map((t) => (
                <button
                  key={t.masterTestId}
                  type="button"
                  className="d-flex justify-content-between w-100 border-0 bg-transparent text-start px-3 py-2"
                  style={{ borderBottom: '1px solid var(--lx-border)' }}
                  onClick={() => { setSelected((s) => [...s, t]); setTestSearch(''); }}
                >
                  <span><strong>{t.name}</strong> <span className="lx-badge lx-badge-muted ms-1">{t.code}</span></span>
                  <span>{rupees(t.price)}</span>
                </button>
              ))}
            </div>
          )}

          {selected.length === 0 ? (
            <p className="text-muted" style={{ fontSize: 'var(--lx-text-sm)' }}>No tests added yet.</p>
          ) : (
            <div className="lx-card mb-3" style={{ overflow: 'hidden' }}>
              {selected.map((t) => (
                <div key={t.masterTestId} className="d-flex justify-content-between align-items-center px-3 py-2" style={{ borderBottom: '1px solid var(--lx-border)' }}>
                  <span><strong>{t.name}</strong> <span className="lx-badge lx-badge-muted ms-1">{t.code}</span></span>
                  <span className="d-flex align-items-center gap-3">
                    {rupees(t.price)}
                    <button type="button" className="btn btn-sm text-danger p-0" onClick={() => setSelected((s) => s.filter((x) => x.masterTestId !== t.masterTestId))}>
                      <i className="bi bi-x-circle" />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Totals */}
          <div className="lx-card lx-card-pad">
            <div className="d-flex justify-content-between mb-2">
              <span className="text-muted">Subtotal</span>
              <strong>{rupees(subtotal)}</strong>
            </div>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="text-muted">Discount (₹)</span>
              <Form.Control type="number" step="any" value={discount} onChange={(e) => setDiscount(e.target.value)} style={{ maxWidth: 120, textAlign: 'right' }} />
            </div>
            <hr className="my-2" />
            <div className="d-flex justify-content-between">
              <strong style={{ color: 'var(--lx-navy)' }}>Total</strong>
              <strong style={{ color: 'var(--lx-teal)', fontSize: '1.15rem' }}>{rupees(total)}</strong>
            </div>
          </div>
      </Drawer>

      <PatientFormModal
        show={showRegister}
        onClose={() => setShowRegister(false)}
        onCreated={(p) => setPatient(p)}
      />
    </>
  );
}
