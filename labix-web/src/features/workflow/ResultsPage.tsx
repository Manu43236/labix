import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

const RESULT_FLAGS = [
  { value: 'N', label: 'Normal' },
  { value: 'H', label: 'High' },
  { value: 'L', label: 'Low' },
];

interface WorkItem {
  id: string;
  testName: string;
  resultValue?: string | null;
  invoice: { number: string; patient: { name: string; age: number; gender: string } };
  masterTest: { unit?: string | null; refRangeLow?: number | null; refRangeHigh?: number | null; refRangeText?: string | null };
}

function refText(m: WorkItem['masterTest']): string {
  if (m.refRangeText) return m.refRangeText;
  if (m.refRangeLow != null && m.refRangeHigh != null) return `${m.refRangeLow}–${m.refRangeHigh}`;
  return '';
}

export function ResultsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<WorkItem | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['worklist'],
    queryFn: () => unwrap<WorkItem[]>(api.get('/workflow/worklist')),
  });

  const columns: Column<WorkItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.invoice.patient.name}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoice.number} · {i.invoice.patient.age}y {i.invoice.patient.gender?.[0]}</div></> },
    { key: 'test', header: 'Test', render: (i) => i.testName },
    { key: 'ref', header: 'Reference', render: (i) => `${refText(i.masterTest)} ${i.masterTest.unit ?? ''}`.trim() || '—' },
    {
      key: 'action',
      header: 'Action',
      render: (i) => (
        <Button size="sm" onClick={() => setEditing(i)}>
          <i className="bi bi-pencil-square me-1" /> Enter Result
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Result Entry" subtitle="Enter results for received samples" />
      {isLoading ? (
        <Loader />
      ) : (
        <DataView
          columns={columns}
          rows={data ?? []}
          rowKey={(i) => i.id}
          empty={{ icon: 'bi-clipboard-check', title: 'Worklist is clear', hint: 'Received samples will appear here.' }}
        />
      )}
      {editing && (
        <ResultModal
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['worklist'] }); setEditing(null); }}
        />
      )}
    </>
  );
}

function ResultModal({ item, onClose, onSaved }: { item: WorkItem; onClose: () => void; onSaved: () => void }) {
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
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.1rem' }}>{item.testName}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger" className="py-2">{error}</Alert>}
        <p className="lx-page-sub mb-3">
          {item.invoice.patient.name} · {item.invoice.number}
          {ref && <> · Reference {ref} {unit}</>}
        </p>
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
      </Modal.Body>
      <Modal.Footer>
        <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
        <Button disabled={!resultValue || mutation.isPending} onClick={() => { setError(''); mutation.mutate(); }}>
          {mutation.isPending ? 'Saving…' : 'Save Result'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
