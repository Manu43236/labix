import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Button, Form } from 'react-bootstrap';
import { Drawer } from '../../components/ui/Drawer';
import { api, errMessage, unwrap } from '../../lib/api';
import { titleCase } from '../../lib/fmt';
import type { StaffUser } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useServerPaged } from '../../lib/useServerPaged';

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
  const [detail, setDetail] = useState<StaffUser | null>(null);
  const [error, setError] = useState('');

  const list = useServerPaged<StaffUser>(['staff'], '/users');

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => unwrap(api.patch(`/users/${id}`, { active })),
    onSuccess: () => { setError(''); setDetail(null); qc.invalidateQueries({ queryKey: ['staff'] }); },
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
  ];

  return (
    <>
      <ListLayout
        head={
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
            <ListToolbar
              pagination={<Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} />}
            />
          </>
        }
      >
        {list.isLoading ? (
          <Loader />
        ) : (
          <DataView columns={columns} rows={list.items} rowKey={(u) => u.id} onRowClick={(u) => setDetail(u)} empty={{ icon: 'bi-person', title: 'No staff yet' }} />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        icon="bi-person-badge"
        title={detail?.name ?? ''}
        footer={
          detail ? (
            <Button
              variant={detail.active ? 'outline-danger' : 'outline-primary'}
              onClick={() => toggle.mutate({ id: detail.id, active: !detail.active })}
              disabled={toggle.isPending}
            >
              <i className={`bi ${detail.active ? 'bi-slash-circle' : 'bi-check-circle'} me-1`} />
              {toggle.isPending ? 'Saving…' : detail.active ? 'Disable Staff' : 'Enable Staff'}
            </Button>
          ) : null
        }
      >
        {detail && (
          <DetailGrid>
            <DetailField label="Role">{titleCase(detail.role)}</DetailField>
            <DetailField label="Mobile">{detail.mobile || '—'}</DetailField>
            <DetailField label="Status">
              <span className={`lx-badge ${detail.active ? 'lx-badge-success' : 'lx-badge-muted'}`}>{detail.active ? 'Active' : 'Disabled'}</span>
            </DetailField>
            <DetailField label="Access" span>{ROLE_HINT[detail.role] ?? '—'}</DetailField>
          </DetailGrid>
        )}
      </Drawer>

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
    <Drawer
      open={show}
      onClose={onClose}
      icon="bi-person-plus"
      title="Add Staff"
      footer={
        <>
          <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="staff-form" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Add Staff'}</Button>
        </>
      }
    >
      <Form id="staff-form" onSubmit={handleSubmit((v) => { setError(''); mutation.mutate(v); })} noValidate>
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
              <Form.Control inputMode="numeric" maxLength={10} {...register('mobile', { required: 'Mobile', pattern: { value: /^[0-9]{10}$/, message: '10 digits' } })} isInvalid={!!formState.errors.mobile} />
              <Form.Control.Feedback type="invalid">{formState.errors.mobile?.message}</Form.Control.Feedback>
            </div>
            <div className="col-5">
              <Form.Label>PIN</Form.Label>
              <Form.Control type="password" inputMode="numeric" maxLength={4} {...register('pin', { required: 'PIN', pattern: { value: /^[0-9]{4}$/, message: 'Exactly 4 digits' } })} isInvalid={!!formState.errors.pin} />
              <Form.Control.Feedback type="invalid">{formState.errors.pin?.message}</Form.Control.Feedback>
            </div>
        </div>
      </Form>
    </Drawer>
  );
}
