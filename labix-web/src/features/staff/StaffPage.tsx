import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { titleCase } from '../../lib/fmt';
import type { StaffUser } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

const ROLES = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'COLLECTOR', 'TECHNICIAN', 'PATHOLOGIST'];

const ROLE_HINT: Record<string, string> = {
  ADMIN: 'Full lab access',
  MANAGER: 'Oversight: billing, reports, operations',
  RECEPTIONIST: 'Patients & billing',
  COLLECTOR: 'Sample collection',
  TECHNICIAN: 'Result entry',
  PATHOLOGIST: 'Verification',
};

export function StaffPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['staff'],
    queryFn: () => unwrap<StaffUser[]>(api.get('/users')),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => unwrap(api.patch(`/users/${id}`, { active })),
    onSuccess: () => { setError(''); qc.invalidateQueries({ queryKey: ['staff'] }); },
    onError: (e) => setError(errMessage(e)),
  });

  const columns: Column<StaffUser>[] = [
    { key: 'name', header: 'Name', primary: true, render: (u) => <strong style={{ color: 'var(--lx-navy)' }}>{u.name}</strong> },
    { key: 'role', header: 'Role', render: (u) => <span className="lx-badge lx-badge-teal">{titleCase(u.role)}</span> },
    { key: 'mobile', header: 'Mobile', render: (u) => u.mobile || '—' },
    {
      key: 'active',
      header: 'Status',
      render: (u) => (
        <span className={`lx-badge ${u.active ? 'lx-badge-success' : 'lx-badge-muted'}`}>{u.active ? 'Active' : 'Disabled'}</span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (u) => (
        <Button
          size="sm"
          variant={u.active ? 'outline-danger' : 'outline-primary'}
          onClick={() => toggle.mutate({ id: u.id, active: !u.active })}
          disabled={toggle.isPending}
        >
          {u.active ? 'Disable' : 'Enable'}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Staff & Roles"
        subtitle="Manage who can access your lab"
        actions={
          <Button onClick={() => setShowForm(true)}>
            <i className="bi bi-person-plus me-1" /> Add Staff
          </Button>
        }
      />
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      {isLoading ? (
        <Loader />
      ) : (
        <DataView columns={columns} rows={data ?? []} rowKey={(u) => u.id} empty={{ icon: 'bi-person', title: 'No staff yet' }} />
      )}
      <AddStaffModal show={showForm} onClose={() => setShowForm(false)} roles={ROLES} roleHint={ROLE_HINT} onSaved={() => qc.invalidateQueries({ queryKey: ['staff'] })} />
    </>
  );
}

interface StaffForm {
  name: string;
  role: string;
  mobile: string;
  pin: string;
}

function AddStaffModal({
  show,
  onClose,
  roles,
  roleHint,
  onSaved,
}: {
  show: boolean;
  onClose: () => void;
  roles: string[];
  roleHint: Record<string, string>;
  onSaved: () => void;
}) {
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, watch, control, formState } = useForm<StaffForm>({ defaultValues: { role: 'RECEPTIONIST' } });
  const role = watch('role');

  const mutation = useMutation({
    mutationFn: (v: StaffForm) => unwrap(api.post('/users', v)),
    onSuccess: () => { onSaved(); reset(); onClose(); },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Modal show={show} onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => { setError(''); mutation.mutate(v); })} noValidate>
        <Modal.Header closeButton>
          <Modal.Title style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.1rem' }}>Add Staff</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger" className="py-2">{error}</Alert>}
          <div className="row g-3">
            <div className="col-12">
              <Form.Label>Full Name</Form.Label>
              <Form.Control {...register('name', { required: 'Name is required' })} isInvalid={!!formState.errors.name} />
            </div>
            <div className="col-12">
              <Form.Label>Role</Form.Label>
              <Controller
                control={control}
                name="role"
                rules={{ required: true }}
                render={({ field }) => (
                  <SearchableSelect
                    value={field.value || ''}
                    onChange={field.onChange}
                    options={roles.map((r) => ({ value: r, label: titleCase(r) }))}
                  />
                )}
              />
              <Form.Text muted>{roleHint[role]}</Form.Text>
            </div>
            <div className="col-7">
              <Form.Label>Mobile</Form.Label>
              <Form.Control inputMode="numeric" {...register('mobile', { required: 'Mobile', pattern: { value: /^[0-9]{10}$/, message: '10 digits' } })} isInvalid={!!formState.errors.mobile} />
              <Form.Control.Feedback type="invalid">{formState.errors.mobile?.message}</Form.Control.Feedback>
            </div>
            <div className="col-5">
              <Form.Label>PIN</Form.Label>
              <Form.Control type="password" inputMode="numeric" {...register('pin', { required: 'PIN', pattern: { value: /^[0-9]{4,6}$/, message: '4-6 digits' } })} isInvalid={!!formState.errors.pin} />
              <Form.Control.Feedback type="invalid">{formState.errors.pin?.message}</Form.Control.Feedback>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Add Staff'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
