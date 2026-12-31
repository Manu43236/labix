import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Form } from 'react-bootstrap';
import { useAuth } from '../../auth/AuthContext';
import { errMessage } from '../../lib/api';
import { landingFor } from '../../components/layout/nav';

// Tenant login — Lab Staff only (Lab Code + Mobile + PIN). No Super Admin here.
export function LoginPage() {
  const { loginLab } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState } = useForm<{ tenantCode: string; mobile: string; pin: string }>();

  const onSubmit = handleSubmit(async (v) => {
    setError('');
    setBusy(true);
    try {
      const user = await loginLab(v.tenantCode.trim(), v.mobile.trim(), v.pin.trim());
      navigate(landingFor(user.role));
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <div className="lx-auth">
      <div className="lx-auth-brandside">
        <img src="/labix_logo.png" alt="LABIX" className="lx-auth-logo" />
        <h2 style={{ fontWeight: 800, marginTop: '2rem', fontSize: '2rem', lineHeight: 1.15 }}>
          Diagnostics,<br />run with precision.
        </h2>
        <p style={{ color: 'var(--lx-text-muted)', maxWidth: 420, marginTop: '1rem', position: 'relative', zIndex: 1 }}>
          Patient registration, invoicing, sample collection, result entry and verified reports —
          one clean workflow for your lab.
        </p>
        <div className="d-flex gap-4 mt-4" style={{ position: 'relative', zIndex: 1 }}>
          {[
            ['bi-people', 'Patients'],
            ['bi-receipt', 'Billing'],
            ['bi-file-earmark-medical', 'Reports'],
          ].map(([icon, label]) => (
            <div key={label} className="text-center">
              <i className={`bi ${icon}`} style={{ fontSize: '1.4rem' }} />
              <div style={{ fontSize: '.75rem', marginTop: 4, color: 'var(--lx-text-muted)' }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="lx-auth-formside">
        <div className="lx-auth-card">
          <img src="/labix_logo.png" alt="LABIX" className="lx-show-mobile mb-4" style={{ height: 40, filter: 'brightness(0) invert(1)' }} />
          <h1 style={{ fontWeight: 800, color: '#fff', fontSize: '1.6rem' }}>Welcome back</h1>
          <p className="mb-4" style={{ fontSize: 'var(--lx-text-sm)', color: 'rgba(255,255,255,.75)' }}>
            Sign in to your lab console.
          </p>

          {error && <Alert variant="danger" className="py-2">{error}</Alert>}

          <Form onSubmit={onSubmit} noValidate>
            <Form.Group className="mb-3">
              <Form.Label>Lab Code</Form.Label>
              <Form.Control
                placeholder="6-character code"
                autoCapitalize="characters"
                maxLength={6}
                style={{ textTransform: 'uppercase' }}
                {...register('tenantCode', {
                  required: 'Lab code is required',
                  pattern: { value: /^[A-Za-z0-9]{6}$/, message: 'Lab code must be 6 characters' },
                })}
                isInvalid={!!formState.errors.tenantCode}
              />
              <Form.Control.Feedback type="invalid">{formState.errors.tenantCode?.message}</Form.Control.Feedback>
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Mobile Number</Form.Label>
              <Form.Control
                inputMode="numeric"
                placeholder="10-digit mobile"
                maxLength={10}
                {...register('mobile', { required: 'Mobile is required', pattern: { value: /^[0-9]{10}$/, message: 'Enter a valid 10-digit mobile' } })}
                isInvalid={!!formState.errors.mobile}
              />
              <Form.Control.Feedback type="invalid">{formState.errors.mobile?.message}</Form.Control.Feedback>
            </Form.Group>
            <Form.Group className="mb-4">
              <Form.Label>PIN</Form.Label>
              <Form.Control
                type="password"
                inputMode="numeric"
                placeholder="••••"
                maxLength={4}
                {...register('pin', { required: 'PIN is required', pattern: { value: /^[0-9]{4}$/, message: 'PIN must be exactly 4 digits' } })}
                isInvalid={!!formState.errors.pin}
              />
              <Form.Control.Feedback type="invalid">{formState.errors.pin?.message}</Form.Control.Feedback>
            </Form.Group>
            <div className="d-flex justify-content-end">
              <Button
                type="submit"
                className="lx-auth-arrow"
                disabled={busy}
                aria-label="Sign in"
                title="Sign in"
              >
                {busy ? (
                  <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                ) : (
                  <i className="bi bi-arrow-right" aria-hidden="true" />
                )}
              </Button>
            </div>
          </Form>
        </div>
      </div>
    </div>
  );
}
