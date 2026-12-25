import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import type { Tenant } from '../../domain/types';

interface FormValues {
  name: string;
  phone?: string;
  city?: string;
  address?: string;
  adminName: string;
  adminMobile: string;
  adminPin: string;
}

export function TenantFormModal({ show, onClose }: { show: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState } = useForm<FormValues>();

  const mutation = useMutation({
    mutationFn: (v: FormValues) =>
      unwrap<Tenant>(
        // No `code` in the payload — the server auto-generates it.
        api.post('/tenants', {
          name: v.name,
          phone: v.phone || undefined,
          city: v.city || undefined,
          address: v.address || undefined,
          admin: { name: v.adminName, mobile: v.adminMobile, pin: v.adminPin },
        }),
      ),
    onSuccess: (tenant) => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      qc.invalidateQueries({ queryKey: ['platform'] });
      reset();
      setCreatedCode(tenant.code);
    },
    onError: (e) => setError(errMessage(e)),
  });

  const submit = handleSubmit((v) => {
    setError('');
    mutation.mutate(v);
  });

  const close = () => {
    setCreatedCode(null);
    setError('');
    onClose();
  };

  // Success view: surface the auto-generated lab code so the admin can share it.
  if (createdCode) {
    return (
      <Modal show={show} onHide={close} centered>
        <Modal.Header closeButton>
          <Modal.Title style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.2rem' }}>
            Lab created
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center">
          <p className="lx-page-sub mb-2">Share this lab code with the lab's staff — they use it to sign in.</p>
          <div
            className="lx-badge lx-badge-teal"
            style={{ fontSize: '1.6rem', fontWeight: 800, letterSpacing: '0.15em', padding: '0.5rem 1rem' }}
          >
            {createdCode}
          </div>
          <Form.Text className="d-block mt-2" muted>
            It also appears in the labs list and on the lab's detail page.
          </Form.Text>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={close}>Done</Button>
        </Modal.Footer>
      </Modal>
    );
  }

  return (
    <Modal show={show} onHide={close} size="lg" centered>
      <Form onSubmit={submit} noValidate>
        <Modal.Header closeButton>
          <Modal.Title style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.2rem' }}>
            Onboard a New Lab
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger" className="py-2">{error}</Alert>}

          <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>Lab details</h6>
          <div className="row g-3 mb-4">
            <div className="col-md-7">
              <Form.Label>Lab Name</Form.Label>
              <Form.Control
                placeholder="e.g. Vizag Diagnostics"
                {...register('name', { required: 'Lab name is required' })}
                isInvalid={!!formState.errors.name}
              />
              <Form.Control.Feedback type="invalid">{formState.errors.name?.message}</Form.Control.Feedback>
            </div>
            <div className="col-md-5">
              <Form.Label>Lab Code</Form.Label>
              <Form.Control value="Auto-generated" disabled readOnly />
              <Form.Text muted>Generated automatically on creation. Staff use it to sign in.</Form.Text>
            </div>
            <div className="col-md-5">
              <Form.Label>Phone</Form.Label>
              <Form.Control {...register('phone')} placeholder="Optional" />
            </div>
            <div className="col-md-7">
              <Form.Label>City</Form.Label>
              <Form.Control {...register('city')} placeholder="Optional" />
            </div>
            <div className="col-12">
              <Form.Label>Address</Form.Label>
              <Form.Control as="textarea" rows={2} {...register('address')} placeholder="Optional" />
            </div>
          </div>

          <div className="lx-card lx-card-pad" style={{ background: 'var(--lx-teal-050)', border: '1px solid #c9e3df' }}>
            <h6 style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>
              <i className="bi bi-person-badge me-1" /> First Admin <span className="lx-badge lx-badge-teal ms-1">Required</span>
            </h6>
            <p className="lx-page-sub mb-3">
              Every lab must have at least one Admin. This login is created now (mobile + PIN).
            </p>
            <div className="row g-3">
              <div className="col-md-12">
                <Form.Label>Admin Name</Form.Label>
                <Form.Control
                  {...register('adminName', { required: 'Admin name is required' })}
                  isInvalid={!!formState.errors.adminName}
                />
                <Form.Control.Feedback type="invalid">{formState.errors.adminName?.message}</Form.Control.Feedback>
              </div>
              <div className="col-md-7">
                <Form.Label>Admin Mobile</Form.Label>
                <Form.Control
                  inputMode="numeric"
                  placeholder="10-digit mobile"
                  {...register('adminMobile', { required: 'Mobile is required', pattern: { value: /^[0-9]{10}$/, message: '10 digits' } })}
                  isInvalid={!!formState.errors.adminMobile}
                />
                <Form.Control.Feedback type="invalid">{formState.errors.adminMobile?.message}</Form.Control.Feedback>
              </div>
              <div className="col-md-5">
                <Form.Label>Admin PIN</Form.Label>
                <Form.Control
                  type="password"
                  inputMode="numeric"
                  placeholder="4-6 digits"
                  {...register('adminPin', { required: 'PIN is required', pattern: { value: /^[0-9]{4,6}$/, message: '4-6 digits' } })}
                  isInvalid={!!formState.errors.adminPin}
                />
                <Form.Control.Feedback type="invalid">{formState.errors.adminPin?.message}</Form.Control.Feedback>
              </div>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" onClick={close} className="border">
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Creating…' : 'Create Lab'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
