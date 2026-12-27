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
import { Switch } from '../../components/ui/Switch';

interface Container {
  id: string;
  name: string;
  category: string | null;
  sampleType: string;
  capColour: string | null;
  additive: string | null;
  volume: string | null;
  sterile: boolean;
  active: boolean;
  isGlobal: boolean;
  enabled: boolean;
}

const COMMON_SAMPLES = ['BLOOD', 'SERUM', 'PLASMA', 'URINE', 'STOOL', 'SEMEN', 'SPUTUM', 'SWAB', 'CSF', 'FLUID', 'OTHER'];
const COMMON_CAPS = ['Red', 'Gold', 'Purple', 'Grey', 'Light Blue', 'Green', 'Blue', 'Yellow', 'White'];

// Map a cap-colour name to a CSS colour for the chip dot; unknown names pass
// through (CSS named colours work), else grey.
export function capColourCss(name?: string | null): string {
  if (!name) return '#cbd5e1';
  const k = name.trim().toLowerCase();
  const map: Record<string, string> = { gold: '#d4af37', 'light blue': '#7dd3fc', grey: '#9ca3af', gray: '#9ca3af', purple: '#a855f7', lavender: '#c4b5fd', white: '#e5e7eb' };
  return map[k] ?? k.replace(/\s+/g, '');
}

function CapDot({ colour }: { colour: string | null }) {
  return <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', marginRight: 8, verticalAlign: 'middle', background: capColourCss(colour), border: '1px solid rgba(0,0,0,.2)' }} />;
}

// Admin Masters → Sample Containers. Super Admin maintains the global standard
// library; a Lab Admin enables/disables library containers and manages its own
// custom ones (global rows are read-only, enable/disable only) — mirrors Units.
export function ContainersPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuper = user?.role === 'SUPER_ADMIN';
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Container | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['containers', 'admin', isSuper],
    queryFn: () => unwrap<Container[]>(api.get(isSuper ? '/containers/library' : '/containers')),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((c) => !q || c.name.toLowerCase().includes(q) || c.sampleType.toLowerCase().includes(q));
  }, [data, search]);

  // Lab: toggle enable/disable for this lab. Super Admin: toggle library active.
  const toggle = useMutation({
    mutationFn: (c: Container) =>
      isSuper
        ? unwrap(api.patch(`/containers/library/${c.id}`, dtoOf(c, { active: !c.active })))
        : unwrap(api.put(`/containers/${c.id}/enabled`, { enabled: !c.enabled })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['containers'] }),
    onError: (e) => setError(errMessage(e)),
  });

  const canEdit = (c: Container) => (isSuper ? c.isGlobal : !c.isGlobal);

  const columns: Column<Container>[] = [
    {
      key: 'name',
      header: 'Container',
      primary: true,
      render: (c) => (
        <>
          <CapDot colour={c.capColour} />
          <strong style={{ color: 'var(--lx-navy)' }}>{c.name}</strong>
          <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{c.sampleType}{c.additive ? ` · ${c.additive}` : ''}{c.volume ? ` · ${c.volume}` : ''}</div>
        </>
      ),
    },
    { key: 'scope', header: 'Scope', render: (c) => (c.isGlobal ? <span className="lx-badge lx-badge-info">Global</span> : <span className="lx-badge lx-badge-muted">Lab</span>) },
    {
      key: 'status',
      header: isSuper ? 'Active' : 'Enabled',
      render: (c) => {
        const on = isSuper ? c.active : c.enabled;
        return on ? <span className="lx-badge lx-badge-success">{isSuper ? 'Active' : 'Enabled'}</span> : <span className="lx-badge lx-badge-muted">{isSuper ? 'Inactive' : 'Disabled'}</span>;
      },
    },
    {
      key: 'actions',
      header: '',
      render: (c) => (
        <div className="d-flex gap-2 justify-content-end">
          {/* Lab can enable/disable any row; SA toggles library active. */}
          {(!isSuper || c.isGlobal) && (
            <button type="button" className="lx-icon-btn" title={(isSuper ? c.active : c.enabled) ? 'Disable' : 'Enable'} onClick={(e) => { e.stopPropagation(); setError(''); toggle.mutate(c); }}>
              <i className={`bi ${(isSuper ? c.active : c.enabled) ? 'bi-toggle-on' : 'bi-toggle-off'}`} />
            </button>
          )}
          {canEdit(c) && (
            <button type="button" className="lx-icon-btn" title="Edit" onClick={(e) => { e.stopPropagation(); setEditing(c); setShowForm(true); }}><i className="bi bi-pencil" /></button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader
              title="Sample Containers"
              subtitle={isSuper ? 'Global standard container library' : 'Enable library tubes or add your own'}
              actions={<Button onClick={() => { setEditing(null); setShowForm(true); }}><i className="bi bi-plus-lg me-1" /> Add Container</Button>}
            />
            <ListToolbar search={search} onSearch={setSearch} placeholder="Search containers…" />
          </>
        }
      >
        {error && <Alert variant="danger" className="py-2">{error}</Alert>}
        {isLoading ? <Loader /> : (
          <DataView
            columns={columns}
            rows={rows}
            rowKey={(c) => c.id}
            empty={{ icon: 'bi-eyedropper', title: 'No containers yet', hint: 'Add a container to use it for tests and collection.' }}
          />
        )}
      </ListLayout>

      {showForm && (
        <ContainerFormModal
          isSuper={isSuper}
          container={editing}
          onClose={() => { setShowForm(false); setEditing(null); }}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['containers'] }); setShowForm(false); setEditing(null); }}
        />
      )}
    </>
  );
}

// Build an UpsertContainerDto from a row, with overrides (used for SA active toggle).
function dtoOf(c: Container, over: Partial<Container> = {}) {
  const m = { ...c, ...over };
  return { name: m.name, sampleType: m.sampleType, category: m.category ?? undefined, capColour: m.capColour ?? undefined, additive: m.additive ?? undefined, volume: m.volume ?? undefined, sterile: m.sterile, active: m.active };
}

function ContainerFormModal({ isSuper, container, onClose, onSaved }: { isSuper: boolean; container: Container | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(container?.name ?? '');
  const [sampleType, setSampleType] = useState(container?.sampleType ?? 'BLOOD');
  const [category, setCategory] = useState(container?.category ?? '');
  const [capColour, setCapColour] = useState(container?.capColour ?? '');
  const [additive, setAdditive] = useState(container?.additive ?? '');
  const [volume, setVolume] = useState(container?.volume ?? '');
  const [sterile, setSterile] = useState(container?.sterile ?? false);
  const [active, setActive] = useState(container?.active ?? true);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => {
      const dto = { name: name.trim(), sampleType: sampleType.trim().toUpperCase(), category: category.trim() || undefined, capColour: capColour.trim() || undefined, additive: additive.trim() || undefined, volume: volume.trim() || undefined, sterile, active };
      const base = isSuper ? '/containers/library' : '/containers';
      return container ? unwrap(api.patch(`${base}/${container.id}`, dto)) : unwrap(api.post(base, dto));
    },
    onSuccess: onSaved,
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open
      onClose={onClose}
      width={460}
      icon="bi-eyedropper"
      title={container ? 'Edit Container' : 'Add Container'}
      footer={
        <>
          <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim() || !sampleType.trim() || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
            {mutation.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      <div className="d-flex align-items-center gap-2 mb-3">
        <CapDot colour={capColour} />
        <span className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>Cap-colour preview</span>
      </div>
      <Form.Label>Name</Form.Label>
      <Form.Control value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Purple EDTA Tube" autoFocus />
      <div className="row g-2 mt-1">
        <div className="col-6">
          <Form.Label>Sample type</Form.Label>
          <Form.Control list="lx-container-samples" value={sampleType} onChange={(e) => setSampleType(e.target.value)} placeholder="BLOOD" />
          <datalist id="lx-container-samples">{COMMON_SAMPLES.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <div className="col-6">
          <Form.Label>Cap colour</Form.Label>
          <Form.Control list="lx-container-caps" value={capColour} onChange={(e) => setCapColour(e.target.value)} placeholder="Purple" />
          <datalist id="lx-container-caps">{COMMON_CAPS.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <div className="col-6">
          <Form.Label>Category</Form.Label>
          <Form.Control value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Vacutainer" />
        </div>
        <div className="col-6">
          <Form.Label>Volume</Form.Label>
          <Form.Control value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="3 mL" />
        </div>
        <div className="col-12">
          <Form.Label>Additive</Form.Label>
          <Form.Control value={additive} onChange={(e) => setAdditive(e.target.value)} placeholder="EDTA (K2/K3)" />
        </div>
      </div>
      <div className="d-flex gap-4 mt-3">
        <Switch checked={sterile} onChange={setSterile} label="Sterile" />
        <Switch checked={active} onChange={setActive} label="Active" />
      </div>
    </Drawer>
  );
}
