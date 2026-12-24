import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';

interface FormValues {
  name: string;
  code: string;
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
  const { register, handleSubmit, reset, formState } = useForm<FormValues>();

  const mutation = useMutation({
    mutationFn: (v: FormValues) =>
      unwrap(
        api.post('/tenants', {
          name: v.name,
          code: v.code.toUpperCase(),
          phone: v.phone || undefined,
          city: v.city || undefined,
          address: v.address || undefined,
          admin: { name: v.adminName, mobile: v.adminMobile, pin: v.adminPin },
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      qc.invalidateQueries({ queryKey: ['platform'] });
      reset();
      onClose();
    },
    onError: (e) => setError(errMessage(e)),
  });

  const submit = handleSubmit((v) => {
    setError('');
    mutation.mutate(v);
  });

  return (
    <Modal show={show} onHide={onClose} size="lg" centered>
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
              <Form.Control
                placeholder="VIZAG01"
                style={{ textTransform: 'uppercase' }}
                {...register('code', { required: 'Lab code is required', minLength: { value: 2, message: 'Too short' } })}
                isInvalid={!!formState.errors.code}
              />
              <Form.Text muted>Staff use this to sign in.</Form.Text>
              <Form.Control.Feedback type="invalid">{formState.errors.code?.message}</Form.Control.Feedback>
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
          <Button variant="light" onClick={onClose} className="border">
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
