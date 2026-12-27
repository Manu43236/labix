import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { Drawer } from '../../components/ui/Drawer';
import { api, errMessage, unwrap } from '../../lib/api';
import { dateTime } from '../../lib/fmt';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { SearchableSelect, SelectOption } from '../../components/ui/SearchableSelect';
import { useServerPaged } from '../../lib/useServerPaged';
import { AddSampleDrawer, SendBackDrawer, ItemTarget } from './WorkflowActions';

interface SampleInfo { id: string; number?: string | null; sampleType: string; serial: string | null; collectedAt: string | null; collectedByName?: string | null }

interface ParamDef { id: string; name: string; unit?: string | null; resultType?: string | null; refLow?: number | null; refHigh?: number | null; refText?: string | null }
interface ParamResult { parameterId?: string | null; name: string; value?: string | null; unit?: string | null; refRange?: string | null; flag?: string | null }

interface WorkItem {
  id: string;
  number?: string | null; // TS-<lab>-<seq>
  testName: string;
  resultValue?: string | null;
  invoice: { number: string | null; visitNumber?: string | null; patient: { name: string; age: number; gender: string } };
  masterTest: { unit?: string | null; refRangeLow?: number | null; refRangeHigh?: number | null; refRangeText?: string | null; parameters?: ParamDef[] };
  paramResults?: ParamResult[];
  samples?: SampleInfo[];
}

const sampleLabel = (s: string) => s.split('_').join(' ');

function SampleProvenance({ samples }: { samples?: SampleInfo[] }) {
  if (!samples || samples.length === 0) return null;
  return (
    <div className="lx-sample-prov">
      <div className="lx-detail-label">Samples</div>
      {samples.map((s) => (
        <div key={s.id} className="lx-sample-prov-row">
          <span className="lx-badge lx-badge-info">{sampleLabel(s.sampleType)}</span>
          <strong>{s.number ?? s.serial ?? '—'}</strong>
          <span className="text-muted">{s.collectedAt ? dateTime(s.collectedAt) : 'not collected'}</span>
        </div>
      ))}
    </div>
  );
}

function refText(m: WorkItem['masterTest']): string {
  if (m.refRangeText) return m.refRangeText;
  if (m.refRangeLow != null && m.refRangeHigh != null) return `${m.refRangeLow}–${m.refRangeHigh}`;
  return '';
}

// Active units for the catalogue/entry dropdown. Select-only; the row's current
// unit is merged in so a legacy free-text unit still shows (item 3).
function useUnitOptions(currentUnits: string[]): SelectOption[] {
  const { data } = useQuery({ queryKey: ['units'], queryFn: () => unwrap<Array<{ name: string }>>(api.get('/units')) });
  return useMemo(() => {
    const names = new Set<string>((data ?? []).map((u) => u.name));
    for (const u of currentUnits) if (u) names.add(u);
    return [{ value: '', label: '—' }, ...Array.from(names).sort().map((n) => ({ value: n, label: n }))];
  }, [data, currentUnits]);
}

export function ResultsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<WorkItem | null>(null);
  const [addTarget, setAddTarget] = useState<ItemTarget | null>(null);
  const [backTarget, setBackTarget] = useState<ItemTarget | null>(null);

  const list = useServerPaged<WorkItem>(['worklist'], '/workflow/worklist');

  const columns: Column<WorkItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.invoice.patient.name}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoice.number ?? i.invoice.visitNumber} · {i.invoice.patient.age}y {i.invoice.patient.gender?.[0]}</div></> },
    { key: 'test', header: 'Test', render: (i) => <>{i.testName}{i.number && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.number}</div>}</> },
    { key: 'ref', header: 'Reference', render: (i) => (i.masterTest.parameters?.length ? `${i.masterTest.parameters.length} parameters` : `${refText(i.masterTest)} ${i.masterTest.unit ?? ''}`.trim() || '—') },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader title="Result Entry" subtitle="Enter results for received samples" />
            <ListToolbar
              pagination={<Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} />}
            />
          </>
        }
      >
        {list.isLoading ? (
          <Loader />
        ) : (
          <DataView
            columns={columns}
            rows={list.items}
            rowKey={(i) => i.id}
            onRowClick={(i) => setEditing(i)}
            empty={{ icon: 'bi-clipboard-check', title: 'Worklist is clear', hint: 'Received samples will appear here.' }}
          />
        )}
      </ListLayout>
      {editing && (
        <ResultModal
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['worklist'] }); qc.invalidateQueries({ queryKey: ['verify-queue'] }); setEditing(null); }}
          onAddSample={() => { setAddTarget({ id: editing.id, label: editing.testName }); setEditing(null); }}
          onSendBack={() => { setBackTarget({ id: editing.id, label: editing.testName }); setEditing(null); }}
        />
      )}
      <AddSampleDrawer target={addTarget} onClose={() => setAddTarget(null)} />
      <SendBackDrawer target={backTarget} onClose={() => setBackTarget(null)} />
    </>
  );
}

interface RowState { parameterId?: string; name: string; value: string; unit: string; ref: string }

function ResultModal({ item, onClose, onSaved, onAddSample, onSendBack }: { item: WorkItem; onClose: () => void; onSaved: () => void; onAddSample: () => void; onSendBack: () => void }) {
  const [error, setError] = useState('');
  const params = item.masterTest.parameters ?? [];
  const isMulti = params.length > 0;

  // Prefill from any prior results (re-edit) so nothing is lost.
  const priorByParam = new Map((item.paramResults ?? []).map((r) => [r.parameterId ?? r.name, r]));
  const [rows, setRows] = useState<RowState[]>(
    isMulti
      ? params.map((p) => {
          const prior = priorByParam.get(p.id) ?? priorByParam.get(p.name);
          return {
            parameterId: p.id,
            name: p.name,
            value: prior?.value ?? '',
            unit: prior?.unit ?? p.unit ?? '',
            ref: prior?.refRange ?? (p.refText ?? (p.refLow != null && p.refHigh != null ? `${p.refLow} - ${p.refHigh}` : '')),
          };
        })
      : [{ name: item.testName, value: item.resultValue ?? '', unit: item.masterTest.unit ?? '', ref: refText(item.masterTest) }],
  );
  const [resultNote, setResultNote] = useState('');

  const unitOptions = useUnitOptions(rows.map((r) => r.unit));
  const setRow = (i: number, patch: Partial<RowState>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const mutation = useMutation({
    mutationFn: () => {
      const body = isMulti
        ? {
            parameters: rows.map((r) => ({ parameterId: r.parameterId, name: r.name, value: r.value, unit: r.unit || undefined })),
            resultNote: resultNote || undefined,
          }
        : {
            resultValue: rows[0].value,
            resultUnit: rows[0].unit || undefined,
            resultNote: resultNote || undefined,
          };
      return unwrap(api.put(`/workflow/items/${item.id}/result`, body));
    },
    onSuccess: onSaved,
    onError: (e) => setError(errMessage(e)),
  });

  const canSave = isMulti ? rows.some((r) => r.value.trim()) : !!rows[0].value.trim();

  return (
    <Drawer
      open
      onClose={onClose}
      width={isMulti ? 640 : 480}
      icon="bi-pencil-square"
      title={item.testName}
      footer={
        <>
          <Button variant="light" className="border" onClick={onSendBack} title="Return to Collection">
            <i className="bi bi-arrow-counterclockwise me-1" /> Send back
          </Button>
          <Button variant="light" className="border" onClick={onAddSample} title="Add another sample">
            <i className="bi bi-droplet-half me-1" /> Add sample
          </Button>
          <Button disabled={!canSave || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
            {mutation.isPending ? 'Saving…' : 'Save Result'}
          </Button>
        </>
      }
    >
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      <p className="lx-page-sub mb-3">
        {item.invoice.patient.name} · {item.invoice.number ?? item.invoice.visitNumber}
      </p>
      <SampleProvenance samples={item.samples} />
      <p className="lx-page-sub mb-2" style={{ fontSize: 'var(--lx-text-xs)' }}>
        <i className="bi bi-info-circle me-1" /> High / Low flags are applied automatically from the reference range.
      </p>

      {isMulti ? (
        <div className="lx-param-entry">
          <div className="lx-param-entry-head">
            <span>Parameter</span><span>Result</span><span>Unit</span><span>Reference</span>
          </div>
          {rows.map((r, i) => (
            <div key={r.parameterId ?? i} className="lx-param-entry-row">
              <span className="lx-param-entry-name">{r.name}</span>
              <Form.Control size="sm" value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} />
              <SearchableSelect value={r.unit} onChange={(v) => setRow(i, { unit: v })} options={unitOptions} />
              <span className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{r.ref || '—'}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="row g-3">
          <div className="col-7">
            <Form.Label>Result</Form.Label>
            <Form.Control value={rows[0].value} onChange={(e) => setRow(0, { value: e.target.value })} autoFocus />
          </div>
          <div className="col-5">
            <Form.Label>Unit</Form.Label>
            <SearchableSelect value={rows[0].unit} onChange={(v) => setRow(0, { unit: v })} options={unitOptions} />
          </div>
          {rows[0].ref && <div className="col-12 text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>Reference: {rows[0].ref}</div>}
        </div>
      )}

      <div className="mt-3">
        <Form.Label>Note <span className="text-muted">(optional)</span></Form.Label>
        <Form.Control as="textarea" rows={2} value={resultNote} onChange={(e) => setResultNote(e.target.value)} />
      </div>
    </Drawer>
  );
}
