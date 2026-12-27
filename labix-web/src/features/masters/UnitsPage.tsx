import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { useAuth } from '../../auth/AuthContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Drawer } from '../../components/ui/Drawer';

interface Unit {
  id: string;
  tenantId: string | null;
  name: string;
  active: boolean;
}

// Admin Masters → Units. Super Admin maintains the global list; a Lab Admin
// maintains its own units (global rows are shown read-only). Duplicate names are
// rejected server-side (unique per scope); units drive the catalogue unit picker.
export function UnitsPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuper = user?.role === 'SUPER_ADMIN';
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Unit | null>(null);
  const [showForm, setShowForm] = useState(false);

  // activeOnly=false so admins can see and reactivate inactive units.
  const { data, isLoading } = useQuery({
    queryKey: ['units', 'admin'],
    queryFn: () => unwrap<Unit[]>(api.get('/units', { params: { activeOnly: 'false' } })),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((u) => !q || u.name.toLowerCase().includes(q));
  }, [data, search]);

  const toggle = useMutation({
    mutationFn: (u: Unit) => unwrap(api.put(`/units/${u.id}/active`, { active: !u.active })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['units'] }),
  });

  const canEdit = (u: Unit) => (isSuper ? u.tenantId === null : u.tenantId === user?.tenantId);

  const columns: Column<Unit>[] = [
    { key: 'name', header: 'Unit', primary: true, render: (u) => <strong style={{ color: 'var(--lx-navy)' }}>{u.name}</strong> },
    { key: 'scope', header: 'Scope', render: (u) => (u.tenantId === null ? <span className="lx-badge lx-badge-info">Global</span> : <span className="lx-badge lx-badge-muted">Lab</span>) },
    { key: 'status', header: 'Status', render: (u) => (u.active ? <span className="lx-badge lx-badge-success">Active</span> : <span className="lx-badge lx-badge-muted">Inactive</span>) },
    {
      key: 'actions',
      header: '',
      render: (u) =>
        canEdit(u) ? (
          <div className="d-flex gap-2 justify-content-end">
            <button type="button" className="lx-icon-btn" title="Edit" onClick={(e) => { e.stopPropagation(); setEditing(u); setShowForm(true); }}><i className="bi bi-pencil" /></button>
            <button type="button" className="lx-icon-btn" title={u.active ? 'Deactivate' : 'Activate'} onClick={(e) => { e.stopPropagation(); toggle.mutate(u); }}>
              <i className={`bi ${u.active ? 'bi-toggle-on' : 'bi-toggle-off'}`} />
            </button>
          </div>
        ) : <span className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>read-only</span>,
    },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader
              title="Units"
              subtitle={isSuper ? 'Global units of measurement' : 'Units of measurement for your lab'}
              actions={<Button onClick={() => { setEditing(null); setShowForm(true); }}><i className="bi bi-plus-lg me-1" /> Add Unit</Button>}
            />
            <ListToolbar search={search} onSearch={setSearch} placeholder="Search units…" />
          </>
        }
      >
        {isLoading ? <Loader /> : (
          <DataView
            columns={columns}
            rows={rows}
            rowKey={(u) => u.id}
            empty={{ icon: 'bi-rulers', title: 'No units yet', hint: 'Add a unit to use it in the test catalogue.' }}
          />
        )}
      </ListLayout>

      {showForm && <UnitFormModal unit={editing} onClose={() => { setShowForm(false); setEditing(null); }} onSaved={() => { qc.invalidateQueries({ queryKey: ['units'] }); setShowForm(false); setEditing(null); }} />}
    </>
  );
}

function UnitFormModal({ unit, onClose, onSaved }: { unit: Unit | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(unit?.name ?? '');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => (unit ? unwrap(api.patch(`/units/${unit.id}`, { name })) : unwrap(api.post('/units', { name }))),
    onSuccess: onSaved,
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open
      onClose={onClose}
      width={420}
      icon="bi-rulers"
      title={unit ? 'Edit Unit' : 'Add Unit'}
      footer={
        <>
          <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim() || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
            {mutation.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      <Form.Label>Unit name</Form.Label>
      <Form.Control value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. mg/dL" autoFocus />
    </Drawer>
  );
}
