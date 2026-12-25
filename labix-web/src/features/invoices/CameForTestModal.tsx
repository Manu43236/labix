import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { rupees, rupeesPlain, toPaise } from '../../lib/fmt';
import type { EnabledTest, Invoice, Patient } from '../../domain/types';

const MOBILE_RE = /^[0-9]{10}$/;

// One-place "Came for Test" flow: mobile lookup → test selection → payment, all in
// a single form. Reuses the existing patient-lookup, patient-create, catalog,
// invoice-create and payment APIs — no backend changes.
export function CameForTestModal({ show, onClose }: { show: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 1 — Patient (mobile-first)
  const [mobile, setMobile] = useState('');
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [found, setFound] = useState<Patient | null>(null);
  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [address, setAddress] = useState('');

  // 2 — Tests
  const [selected, setSelected] = useState<EnabledTest[]>([]);
  const [testSearch, setTestSearch] = useState('');
  const [discount, setDiscount] = useState('0');

  // 3 — Payment
  const [advance, setAdvance] = useState('0');
  const [mode, setMode] = useState('CASH');

  // Retry safety: remember what we already created so a failed later step does
  // not duplicate a patient or invoice on resubmit.
  const createdPatientId = useRef<string | null>(null);
  const createdInvoiceId = useRef<string | null>(null);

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
  const advancePaise = toPaise(advance);
  const balanceDue = total - advancePaise;

  const mobileValid = MOBILE_RE.test(mobile);
  const patientReady = !!found || (searched && !!name && !!gender && !!age);
  const advanceValid = advancePaise >= 0 && advancePaise <= total;
  const hasTests = selected.length > 0;
  const paymentReady = mobileValid && patientReady && hasTests && advanceValid;
  const canSubmit = paymentReady && !submitting;

  // Stepper reflects progress from existing form state — purely visual.
  const stepsDone = [mobileValid && patientReady, hasTests, paymentReady];
  const currentStep = stepsDone.findIndex((d) => !d);
  const stepLabels = ['Patient', 'Tests', 'Payment'];

  const reset = () => {
    setError('');
    setMobile(''); setSearching(false); setSearched(false); setFound(null);
    setName(''); setGender(''); setAge(''); setAddress('');
    setSelected([]); setTestSearch(''); setDiscount('0');
    setAdvance('0'); setMode('CASH');
    createdPatientId.current = null;
    createdInvoiceId.current = null;
  };
  const close = () => { reset(); onClose(); };

  const onMobileChange = (v: string) => {
    setMobile(v.replace(/\D/g, '').slice(0, 10));
    setSearched(false);
    setFound(null);
    createdPatientId.current = null;
  };

  const search = async () => {
    if (!mobileValid) { setError('Enter a valid 10-digit mobile number'); return; }
    setError('');
    setSearching(true);
    try {
      const p = await unwrap<Patient | null>(api.get('/patients/lookup', { params: { mobile } }));
      setFound(p);
      setSearched(true);
      if (!p) { setName(''); setGender(''); setAge(''); setAddress(''); }
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setSearching(false);
    }
  };

  const submit = async () => {
    if (!canSubmit) return;
    setError('');
    setSubmitting(true);
    try {
      // 1. Resolve patient: existing, already-created on a prior try, or new.
      let patientId = found?.id ?? createdPatientId.current;
      if (!patientId) {
        const p = await unwrap<Patient>(
          api.post('/patients', { mobile, name, gender, age: Number(age), address: address || undefined }),
        );
        patientId = p.id;
        createdPatientId.current = p.id;
      }

      // 2. Create the invoice (skip if a retry already created it).
      let invoiceId = createdInvoiceId.current;
      if (!invoiceId) {
        const inv = await unwrap<Invoice>(
          api.post('/invoices', {
            patientId,
            items: selected.map((t) => ({ masterTestId: t.masterTestId })),
            discount: toPaise(discount),
          }),
        );
        invoiceId = inv.id;
        createdInvoiceId.current = inv.id;
      }

      // 3. Record the advance, if any.
      if (advancePaise > 0) {
        await unwrap(api.post(`/invoices/${invoiceId}/payments`, { amount: advancePaise, mode }));
      }

      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['patients'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['collection'] });
      const dest = invoiceId;
      reset();
      onClose();
      navigate(`/invoices/${dest}`);
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal show={show} onHide={close} size="lg" centered scrollable fullscreen="sm-down">
      <Modal.Header closeButton>
        <Modal.Title as="div" className="d-flex align-items-center gap-2">
          <span className="lx-modal-icon"><i className="bi bi-clipboard2-pulse" /></span>
          <div>
            <div style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.1rem', lineHeight: 1.1 }}>Came for Test</div>
            <div className="lx-modal-sub">Register, add tests &amp; take payment — one flow</div>
          </div>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {/* Stepper — current & completed states derived from form state */}
        <div className="lx-stepper">
          {stepLabels.map((label, i) => {
            const done = stepsDone[i];
            const current = !done && i === currentStep;
            return (
              <div
                key={label}
                className={`lx-stepper-item${done ? ' is-done' : ''}${current ? ' is-current' : ''}`}
              >
                <span className="lx-stepper-dot">
                  {done ? <i className="bi bi-check-lg" /> : i + 1}
                </span>
                <span className="lx-stepper-label">{label}</span>
              </div>
            );
          })}
        </div>

        {error && <Alert variant="danger" className="py-2">{error}</Alert>}

        {/* 1 — Patient */}
        <div className="lx-step">
          <span className="lx-step-badge">{stepsDone[0] ? <i className="bi bi-check-lg" /> : 1}</span>
          <div>
            <div className="lx-step-title">Patient</div>
            <p className="lx-step-sub">Look up by mobile, or add a new one</p>
          </div>
        </div>
        <div className="d-flex gap-2 mb-2">
          <Form.Control
            inputMode="numeric"
            placeholder="10-digit mobile number"
            value={mobile}
            onChange={(e) => onMobileChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } }}
            isInvalid={!!mobile && !mobileValid}
          />
          <Button variant="outline-primary" style={{ whiteSpace: 'nowrap' }} disabled={!mobileValid || searching} onClick={search}>
            <i className="bi bi-search me-1" /> {searching ? 'Searching…' : 'Search'}
          </Button>
        </div>

        {found && (
          <div className="lx-card lx-card-pad mb-3" style={{ borderLeft: '3px solid var(--lx-success)' }}>
            <div className="lx-stat-label"><i className="bi bi-check-circle-fill text-success me-1" />Existing patient</div>
            <strong>{found.name}</strong>
            <div className="text-muted" style={{ fontSize: 'var(--lx-text-sm)' }}>
              {found.mobile} · {found.gender} · {found.age} yrs
            </div>
          </div>
        )}

        {searched && !found && (
          <div className="lx-card lx-card-pad mb-3">
            <div className="lx-stat-label mb-2">
              <i className="bi bi-person-plus text-primary me-1" />New patient — will be created on submit
            </div>
            <div className="row g-3">
              <div className="col-12">
                <Form.Label>Full Name</Form.Label>
                <Form.Control value={name} onChange={(e) => setName(e.target.value)} autoFocus />
              </div>
              <div className="col-7">
                <Form.Label>Gender</Form.Label>
                <Form.Select value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="">Select…</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </Form.Select>
              </div>
              <div className="col-5">
                <Form.Label>Age</Form.Label>
                <Form.Control type="number" min={0} max={130} value={age} onChange={(e) => setAge(e.target.value)} />
              </div>
              <div className="col-12">
                <Form.Label>Address <span className="text-muted">(optional)</span></Form.Label>
                <Form.Control as="textarea" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
            </div>
          </div>
        )}

        {/* 2 — Tests */}
        <div className="lx-step">
          <span className="lx-step-badge">{stepsDone[1] ? <i className="bi bi-check-lg" /> : 2}</span>
          <div>
            <div className="lx-step-title">Tests</div>
            <p className="lx-step-sub">Search and add the tests ordered</p>
          </div>
        </div>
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

        {/* 3 — Payment */}
        <div className="lx-step">
          <span className="lx-step-badge">{stepsDone[2] ? <i className="bi bi-check-lg" /> : 3}</span>
          <div>
            <div className="lx-step-title">Payment</div>
            <p className="lx-step-sub">Apply discount and collect any advance</p>
          </div>
        </div>
        <div className="lx-card lx-card-pad">
          <div className="d-flex justify-content-between mb-2">
            <span className="text-muted">Subtotal</span>
            <strong>{rupees(subtotal)}</strong>
          </div>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="text-muted">Discount (₹)</span>
            <Form.Control type="number" step="any" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} style={{ maxWidth: 120, textAlign: 'right' }} />
          </div>
          <div className="d-flex justify-content-between mb-2">
            <strong style={{ color: 'var(--lx-navy)' }}>Total</strong>
            <strong style={{ color: 'var(--lx-teal)' }}>{rupees(total)}</strong>
          </div>
          <hr className="my-2" />
          <div className="d-flex justify-content-between align-items-center mb-1">
            <span className="text-muted">Advance now (₹)</span>
            <div className="d-flex gap-2">
              <Form.Control
                type="number"
                step="any"
                min={0}
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
                isInvalid={!advanceValid}
                style={{ maxWidth: 120, textAlign: 'right' }}
              />
              <Button size="sm" variant="outline-primary" style={{ whiteSpace: 'nowrap' }} onClick={() => setAdvance(rupeesPlain(total))}>Full</Button>
            </div>
          </div>
          {!advanceValid && <div className="text-danger mb-1" style={{ fontSize: 'var(--lx-text-xs)' }}>Advance must be between 0 and the total.</div>}
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="text-muted">Mode</span>
            <Form.Select value={mode} onChange={(e) => setMode(e.target.value)} style={{ maxWidth: 160 }}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </Form.Select>
          </div>
          <hr className="my-2" />
          <div className="d-flex justify-content-between">
            <strong>Balance due</strong>
            <strong style={{ color: balanceDue > 0 ? 'var(--lx-danger)' : 'var(--lx-success)' }}>{rupees(balanceDue)}</strong>
          </div>
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="light" className="border" onClick={close}>Cancel</Button>
        <button type="button" className="btn lx-btn-cta" disabled={!canSubmit} onClick={submit}>
          <i className="bi bi-receipt" />
          {submitting ? 'Submitting…' : `Save & Bill · ₹${rupeesPlain(total)}`}
        </button>
      </Modal.Footer>
    </Modal>
  );
}
