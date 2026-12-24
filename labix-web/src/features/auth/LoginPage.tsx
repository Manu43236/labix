import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Form } from 'react-bootstrap';
import { useAuth } from '../../auth/AuthContext';
import { errMessage } from '../../lib/api';

type Mode = 'lab' | 'admin';

export function LoginPage() {
  const { loginAdmin, loginLab } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('lab');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const lab = useForm<{ tenantCode: string; mobile: string; pin: string }>();
  const admin = useForm<{ email: string; password: string }>();

  const onLab = lab.handleSubmit(async (v) => {
    setError('');
    setBusy(true);
    try {
      await loginLab(v.tenantCode.trim(), v.mobile.trim(), v.pin.trim());
      navigate('/');
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(false);
    }
  });

  const onAdmin = admin.handleSubmit(async (v) => {
    setError('');
    setBusy(true);
    try {
      await loginAdmin(v.email.trim(), v.password);
      navigate('/');
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <div className="lx-auth">
      <div className="lx-auth-brandside">
        <img src="/labix_logo.png" alt="LABIX" style={{ height: 52, filter: 'brightness(0) invert(1)', width: 'fit-content' }} />
        <h2 style={{ fontWeight: 800, marginTop: '2rem', fontSize: '2rem', lineHeight: 1.15 }}>
          Diagnostics,<br />run with precision.
        </h2>
        <p style={{ color: 'rgba(255,255,255,.75)', maxWidth: 420, marginTop: '1rem', position: 'relative', zIndex: 1 }}>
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
              <div style={{ fontSize: '.75rem', marginTop: 4, color: 'rgba(255,255,255,.8)' }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="lx-auth-formside">
        <div className="lx-auth-card">
          <img src="/labix_logo.png" alt="LABIX" className="lx-show-mobile mb-4" style={{ height: 40 }} />
          <h1 style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.6rem' }}>Welcome back</h1>
          <p className="text-muted mb-4" style={{ fontSize: 'var(--lx-text-sm)' }}>
            Sign in to continue to your lab console.
          </p>

          <div className="lx-segment mb-4">
            <button className={mode === 'lab' ? 'active' : ''} onClick={() => { setMode('lab'); setError(''); }}>
              Lab Staff
            </button>
            <button className={mode === 'admin' ? 'active' : ''} onClick={() => { setMode('admin'); setError(''); }}>
              Super Admin
            </button>
          </div>

          {error && <Alert variant="danger" className="py-2">{error}</Alert>}

          {mode === 'lab' ? (
            <Form onSubmit={onLab} noValidate>
              <Form.Group className="mb-3">
                <Form.Label>Lab Code</Form.Label>
                <Form.Control
                  placeholder="e.g. VIZAG01"
                  autoCapitalize="characters"
                  {...lab.register('tenantCode', { required: 'Lab code is required' })}
                  isInvalid={!!lab.formState.errors.tenantCode}
                />
                <Form.Control.Feedback type="invalid">
                  {lab.formState.errors.tenantCode?.message}
                </Form.Control.Feedback>
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Mobile Number</Form.Label>
                <Form.Control
                  inputMode="numeric"
                  placeholder="10-digit mobile"
                  {...lab.register('mobile', { required: 'Mobile is required', pattern: { value: /^[0-9]{10}$/, message: 'Enter a valid 10-digit mobile' } })}
                  isInvalid={!!lab.formState.errors.mobile}
                />
                <Form.Control.Feedback type="invalid">
                  {lab.formState.errors.mobile?.message}
                </Form.Control.Feedback>
              </Form.Group>
              <Form.Group className="mb-4">
                <Form.Label>PIN</Form.Label>
                <Form.Control
                  type="password"
                  inputMode="numeric"
                  placeholder="••••"
                  {...lab.register('pin', { required: 'PIN is required' })}
                  isInvalid={!!lab.formState.errors.pin}
                />
                <Form.Control.Feedback type="invalid">
                  {lab.formState.errors.pin?.message}
                </Form.Control.Feedback>
              </Form.Group>
              <Button type="submit" className="w-100" disabled={busy}>
                {busy ? 'Signing in…' : 'Sign in'}
              </Button>
            </Form>
          ) : (
            <Form onSubmit={onAdmin} noValidate>
              <Form.Group className="mb-3">
                <Form.Label>Email</Form.Label>
                <Form.Control
                  type="email"
                  placeholder="admin@labix.in"
                  {...admin.register('email', { required: 'Email is required' })}
                  isInvalid={!!admin.formState.errors.email}
                />
                <Form.Control.Feedback type="invalid">
                  {admin.formState.errors.email?.message}
                </Form.Control.Feedback>
              </Form.Group>
              <Form.Group className="mb-4">
                <Form.Label>Password</Form.Label>
                <Form.Control
                  type="password"
                  placeholder="••••••••"
                  {...admin.register('password', { required: 'Password is required' })}
                  isInvalid={!!admin.formState.errors.password}
                />
                <Form.Control.Feedback type="invalid">
                  {admin.formState.errors.password?.message}
                </Form.Control.Feedback>
              </Form.Group>
              <Button type="submit" className="w-100" disabled={busy}>
                {busy ? 'Signing in…' : 'Sign in'}
              </Button>
            </Form>
          )}
        </div>
      </div>
    </div>
  );
}
