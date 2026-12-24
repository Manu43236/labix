import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Form } from 'react-bootstrap';
import { useAuth } from '../../auth/AuthContext';
import { errMessage } from '../../lib/api';

// Hidden route /super-admin/login — platform console. Not linked from tenant UI.
export function SuperAdminLoginPage() {
  const { loginAdmin } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState } = useForm<{ email: string; password: string }>();

  const onSubmit = handleSubmit(async (v) => {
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
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '2rem',
        background: 'linear-gradient(145deg, var(--lx-navy) 0%, var(--lx-teal-700) 100%)',
      }}
    >
      <div className="lx-card lx-card-pad" style={{ width: '100%', maxWidth: 400 }}>
        <div className="text-center mb-4">
          <img src="/labix_logo.png" alt="LABIX" style={{ height: 40 }} />
          <div className="lx-badge lx-badge-teal mt-2">Platform Console</div>
        </div>
        <h1 style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.4rem' }}>Super Admin</h1>
        <p className="text-muted mb-4" style={{ fontSize: 'var(--lx-text-sm)' }}>
          Restricted access.
        </p>

        {error && <Alert variant="danger" className="py-2">{error}</Alert>}

        <Form onSubmit={onSubmit} noValidate>
          <Form.Group className="mb-3">
            <Form.Label>Email</Form.Label>
            <Form.Control
              type="email"
              placeholder="admin@labix.in"
              {...register('email', { required: 'Email is required' })}
              isInvalid={!!formState.errors.email}
            />
            <Form.Control.Feedback type="invalid">{formState.errors.email?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-4">
            <Form.Label>Password</Form.Label>
            <Form.Control
              type="password"
              placeholder="••••••••"
              {...register('password', { required: 'Password is required' })}
              isInvalid={!!formState.errors.password}
            />
            <Form.Control.Feedback type="invalid">{formState.errors.password?.message}</Form.Control.Feedback>
          </Form.Group>
          <Button type="submit" className="w-100" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </Form>
      </div>
    </div>
  );
}
