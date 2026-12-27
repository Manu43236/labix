import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useServerPaged } from '../../lib/useServerPaged';
import { AddSampleDrawer, SendBackDrawer, ItemTarget } from './WorkflowActions';

const RESULT_FLAGS = [
  { value: 'N', label: 'Normal' },
  { value: 'H', label: 'High' },
  { value: 'L', label: 'Low' },
];

interface SampleInfo { id: string; number?: string | null; sampleType: string; serial: string | null; collectedAt: string | null; collectedByName?: string | null }

interface WorkItem {
  id: string;
  number?: string | null; // TS-<lab>-<seq>
  testName: string;
  resultValue?: string | null;
  invoice: { number: string | null; visitNumber?: string | null; patient: { name: string; age: number; gender: string } };
  masterTest: { unit?: string | null; refRangeLow?: number | null; refRangeHigh?: number | null; refRangeText?: string | null };
  samples?: SampleInfo[];
}

const sampleLabel = (s: string) => s.split('_').join(' ');

// Read-only sample provenance (serial + collection time) shown in result/verify
// drawers — distinct from the result entry time.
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

export function ResultsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<WorkItem | null>(null);
  const [addTarget, setAddTarget] = useState<ItemTarget | null>(null);
  const [backTarget, setBackTarget] = useState<ItemTarget | null>(null);

  const list = useServerPaged<WorkItem>(['worklist'], '/workflow/worklist');

  const columns: Column<WorkItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.invoice.patient.name}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoice.number ?? i.invoice.visitNumber} · {i.invoice.patient.age}y {i.invoice.patient.gender?.[0]}</div></> },
    { key: 'test', header: 'Test', render: (i) => <>{i.testName}{i.number && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.number}</div>}</> },
    { key: 'ref', header: 'Reference', render: (i) => `${refText(i.masterTest)} ${i.masterTest.unit ?? ''}`.trim() || '—' },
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

function ResultModal({ item, onClose, onSaved, onAddSample, onSendBack }: { item: WorkItem; onClose: () => void; onSaved: () => void; onAddSample: () => void; onSendBack: () => void }) {
  const [error, setError] = useState('');
  const [resultValue, setResultValue] = useState(item.resultValue ?? '');
  const [resultFlag, setResultFlag] = useState('N');
  const [resultNote, setResultNote] = useState('');
  const unit = item.masterTest.unit ?? '';
  const ref = refText(item.masterTest);

  const mutation = useMutation({
    mutationFn: () =>
      unwrap(
        api.put(`/workflow/items/${item.id}/result`, {
          resultValue,
          resultUnit: unit || undefined,
          refRange: ref || undefined,
          resultFlag,
          resultNote: resultNote || undefined,
        }),
      ),
    onSuccess: onSaved,
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open
      onClose={onClose}
      width={480}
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
          <Button disabled={!resultValue || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
            {mutation.isPending ? 'Saving…' : 'Save Result'}
          </Button>
        </>
      }
    >
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}
      <p className="lx-page-sub mb-3">
        {item.invoice.patient.name} · {item.invoice.number ?? item.invoice.visitNumber}
        {ref && <> · Reference {ref} {unit}</>}
      </p>
      <SampleProvenance samples={item.samples} />
      <div className="row g-3">
        <div className="col-7">
          <Form.Label>Result {unit && <span className="text-muted">({unit})</span>}</Form.Label>
          <Form.Control value={resultValue} onChange={(e) => setResultValue(e.target.value)} autoFocus />
        </div>
        <div className="col-5">
          <Form.Label>Flag</Form.Label>
          <SearchableSelect value={resultFlag} onChange={setResultFlag} options={RESULT_FLAGS} />
        </div>
        <div className="col-12">
          <Form.Label>Note <span className="text-muted">(optional)</span></Form.Label>
          <Form.Control as="textarea" rows={2} value={resultNote} onChange={(e) => setResultNote(e.target.value)} />
        </div>
      </div>
    </Drawer>
  );
}
