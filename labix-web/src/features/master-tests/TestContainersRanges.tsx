import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

// ---- shared shapes (mirror the containers/ranges API) ----
interface ContainerView {
  id: string;
  name: string;
  sampleType: string;
  capColour: string | null;
  additive: string | null;
  volume: string | null;
  isGlobal: boolean;
  enabled: boolean;
}
interface ResolvedContainers { default: ContainerView | null; alternatives: ContainerView[] }

interface ParamRef { id?: string; name: string }

interface RangeRow {
  gender: string; // '' = any
  ageMin: string;
  ageMax: string;
  pregnancy: string; // ANY | PREGNANT | NOT_PREGNANT
  refLow: string;
  refHigh: string;
  criticalLow: string;
  criticalHigh: string;
  refText: string;
}

const GENDERS = [
  { value: '', label: 'Any' },
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
];
const PREGNANCY = [
  { value: 'ANY', label: 'Any' },
  { value: 'PREGNANT', label: 'Pregnant' },
  { value: 'NOT_PREGNANT', label: 'Not pregnant' },
];

const emptyRange = (): RangeRow => ({ gender: '', ageMin: '', ageMax: '', pregnancy: 'ANY', refLow: '', refHigh: '', criticalLow: '', criticalHigh: '', refText: '' });
const capDot = (c: string | null) => {
  if (!c) return '#cbd5e1';
  const k = c.trim().toLowerCase();
  const map: Record<string, string> = { gold: '#d4af37', 'light blue': '#7dd3fc', grey: '#9ca3af', gray: '#9ca3af', purple: '#a855f7' };
  return map[k] ?? k.replace(/\s+/g, '');
};

// Per-test sample container (lab override — always lab-specific) + demographic
// reference ranges. Rendered in the Test Catalog detail drawer; ADMIN endpoints.
export function TestContainersRanges({ masterTestId, parameters, ownTest }: { masterTestId: string; parameters: ParamRef[]; ownTest: boolean }) {
  return (
    <div className="space-y-3">
      <div className="lx-detail-section">
        <h3 className="lx-detail-section-title">Sample container</h3>
        <ContainerOverride masterTestId={masterTestId} />
      </div>
      <div className="lx-detail-section">
        <h3 className="lx-detail-section-title">Reference ranges</h3>
        {!ownTest && (
          <Alert variant="warning" className="py-2" style={{ fontSize: 'var(--lx-text-xs)' }}>
            <i className="bi bi-exclamation-triangle me-1" /> This is a platform library test — reference ranges are shared across all labs.
          </Alert>
        )}
        <RangesPanel masterTestId={masterTestId} parameters={parameters} />
      </div>
    </div>
  );
}

function ContainerOverride({ masterTestId }: { masterTestId: string }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');

  const resolved = useQuery({
    queryKey: ['test-containers', masterTestId],
    queryFn: () => unwrap<ResolvedContainers>(api.get(`/containers/test/${masterTestId}`)),
  });
  const all = useQuery({
    queryKey: ['containers', 'enabled'],
    queryFn: () => unwrap<ContainerView[]>(api.get('/containers', { params: { enabledOnly: 'true' } })),
  });

  const save = useMutation({
    mutationFn: (containerId: string | null) => unwrap(api.put(`/containers/test/${masterTestId}/override`, { containerId })),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['test-containers', masterTestId] }); },
    onError: (e) => setError(errMessage(e)),
  });

  const def = resolved.data?.default ?? null;
  const options = [
    { value: '', label: 'Use standard default' },
    ...(all.data ?? []).map((c) => ({ value: c.id, label: `${c.name} · ${c.sampleType}` })),
  ];

  return (
    <div>
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      <div className="d-flex align-items-center gap-2 mb-2" style={{ fontSize: 'var(--lx-text-sm)' }}>
        <span className="text-muted">Default:</span>
        {def ? (
          <span className="lx-badge" style={{ background: 'var(--lx-surface-2)', color: 'var(--lx-text)' }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', marginRight: 6, verticalAlign: 'middle', background: capDot(def.capColour), border: '1px solid rgba(0,0,0,.2)' }} />
            {def.name} · {def.sampleType}
          </span>
        ) : <span className="text-muted">none mapped</span>}
      </div>
      <Form.Label>Override default container for this lab</Form.Label>
      <SearchableSelect
        value={def?.id ?? ''}
        onChange={(v) => { setError(''); save.mutate(v || null); }}
        options={options}
        placeholder="Use standard default"
      />
      <div className="text-muted mt-1" style={{ fontSize: 'var(--lx-text-xs)' }}>
        Pick a container to override the standard default, or choose “Use standard default” to clear the override.
      </div>
    </div>
  );
}

function RangesPanel({ masterTestId, parameters }: { masterTestId: string; parameters: ParamRef[] }) {
  // Multi-parameter tests target a parameter; single-value tests target the test.
  const withIds = parameters.filter((p) => p.id);
  const [target, setTarget] = useState<string>(withIds.length ? `param:${withIds[0].id}` : `test:${masterTestId}`);

  const targetOptions = withIds.length
    ? withIds.map((p) => ({ value: `param:${p.id}`, label: p.name }))
    : [{ value: `test:${masterTestId}`, label: 'Whole test' }];

  const [kind, id] = target.split(':');
  const query = kind === 'param' ? { parameterId: id } : { masterTestId: id };

  return (
    <div>
      {withIds.length > 1 && (
        <div className="mb-2">
          <Form.Label>Parameter</Form.Label>
          <SearchableSelect value={target} onChange={setTarget} options={targetOptions} />
        </div>
      )}
      {/* key forces a reload/reseed when the target changes */}
      <RangesEditor key={target} query={query} />
    </div>
  );
}

function RangesEditor({ query }: { query: { parameterId?: string; masterTestId?: string } }) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<RangeRow[]>([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const existing = useQuery({
    queryKey: ['ranges', query],
    queryFn: () => unwrap<Array<Record<string, unknown>>>(api.get('/ranges', { params: query })),
  });

  // Seed local editor state once the server rows arrive.
  useEffect(() => {
    if (!existing.data) return;
    setRows(existing.data.map((r) => ({
      gender: (r.gender as string) ?? '',
      ageMin: r.ageMin == null ? '' : String(r.ageMin),
      ageMax: r.ageMax == null ? '' : String(r.ageMax),
      pregnancy: (r.pregnancy as string) ?? 'ANY',
      refLow: r.refLow == null ? '' : String(r.refLow),
      refHigh: r.refHigh == null ? '' : String(r.refHigh),
      criticalLow: r.criticalLow == null ? '' : String(r.criticalLow),
      criticalHigh: r.criticalHigh == null ? '' : String(r.criticalHigh),
      refText: (r.refText as string) ?? '',
    })));
  }, [existing.data]);

  const setRow = (i: number, patch: Partial<RangeRow>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const num = (s: string) => (s.trim() === '' ? null : Number(s));

  const save = useMutation({
    mutationFn: () => unwrap(api.put('/ranges', {
      ...query,
      ranges: rows.map((r) => ({
        gender: r.gender || null,
        ageMin: num(r.ageMin),
        ageMax: num(r.ageMax),
        pregnancy: r.pregnancy || 'ANY',
        refLow: num(r.refLow),
        refHigh: num(r.refHigh),
        criticalLow: num(r.criticalLow),
        criticalHigh: num(r.criticalHigh),
        refText: r.refText.trim() || null,
      })),
    })),
    onSuccess: () => { setSaved(true); setTimeout(() => setSaved(false), 2000); qc.invalidateQueries({ queryKey: ['ranges', query] }); },
    onError: (e) => setError(errMessage(e)),
  });

  if (existing.isLoading) return <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>Loading ranges…</div>;

  return (
    <div>
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      {rows.length === 0 && <div className="text-muted mb-2" style={{ fontSize: 'var(--lx-text-xs)' }}>No ranges yet — add demographic-specific rows below.</div>}
      {rows.map((r, i) => (
        <div key={i} className="lx-range-row">
          <div className="lx-range-grid">
            <label>Gender<SearchableSelect value={r.gender} onChange={(v) => setRow(i, { gender: v })} options={GENDERS} /></label>
            <label>Age from<input className="form-control form-control-sm" type="number" value={r.ageMin} onChange={(e) => setRow(i, { ageMin: e.target.value })} /></label>
            <label>Age to<input className="form-control form-control-sm" type="number" value={r.ageMax} onChange={(e) => setRow(i, { ageMax: e.target.value })} /></label>
            <label>Pregnancy<SearchableSelect value={r.pregnancy} onChange={(v) => setRow(i, { pregnancy: v })} options={PREGNANCY} /></label>
            <label>Ref low<input className="form-control form-control-sm" type="number" value={r.refLow} onChange={(e) => setRow(i, { refLow: e.target.value })} /></label>
            <label>Ref high<input className="form-control form-control-sm" type="number" value={r.refHigh} onChange={(e) => setRow(i, { refHigh: e.target.value })} /></label>
            <label>Critical low<input className="form-control form-control-sm" type="number" value={r.criticalLow} onChange={(e) => setRow(i, { criticalLow: e.target.value })} /></label>
            <label>Critical high<input className="form-control form-control-sm" type="number" value={r.criticalHigh} onChange={(e) => setRow(i, { criticalHigh: e.target.value })} /></label>
            <label className="lx-range-text">Text (non-numeric)<input className="form-control form-control-sm" value={r.refText} onChange={(e) => setRow(i, { refText: e.target.value })} placeholder="e.g. Negative" /></label>
          </div>
          <button type="button" className="lx-icon-btn danger" title="Remove row" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}><i className="bi bi-trash" /></button>
        </div>
      ))}
      <div className="d-flex gap-2 mt-2">
        <Button size="sm" variant="outline-primary" onClick={() => setRows((rs) => [...rs, emptyRange()])}><i className="bi bi-plus-lg me-1" /> Add row</Button>
        <Button size="sm" onClick={() => { setError(''); save.mutate(); }} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save ranges'}</Button>
        {saved && <span className="text-success align-self-center" style={{ fontSize: 'var(--lx-text-xs)' }}><i className="bi bi-check2 me-1" />Saved</span>}
      </div>
    </div>
  );
}
