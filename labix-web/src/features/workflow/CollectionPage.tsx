import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { dateTime } from '../../lib/fmt';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { useServerPaged } from '../../lib/useServerPaged';
import { WorkflowStatusBadge } from '../../components/ui/StatusBadge';
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useAuth, canCancel } from '../../auth/AuthContext';
import { CancelDrawer, CancelTarget } from '../invoices/CancelDrawer';
import { CollectionHistory } from './CollectionHistory';

interface Sample {
  id: string;
  number: string | null; // COL-<lab>-<seq>
  sampleType: string;
  serial: string | null;
  collected: boolean;
  collectedAt: string | null;
  condition: string | null;
  remarks: string | null;
  collectedByName: string | null;
  // Container (tube) resolved for this sample — shown as a cap-colour chip.
  containerName?: string | null;
  capColour?: string | null;
  additive?: string | null;
  volume?: string | null;
  rejectedCount?: number | null;
}

interface QueueItem {
  id: string;
  number?: string | null; // TS-<lab>-<seq>
  testName: string;
  price: number;
  status: 'PENDING' | 'COLLECTED';
  sampleType?: string | null;
  invoiceNumber: string | null;
  visitNumber?: string | null;
  invoiceCreatedAt?: string;
  balance: number;
  patientName: string;
  patientMobile: string;
  samplesTotal: number;
  samplesCollected: number;
  movedToResultEntry?: boolean;
  samples: Sample[];
}

const CONDITIONS = ['Good', 'Haemolysed', 'Clotted', 'Insufficient', 'Lipaemic', 'Icteric', 'Rejected'].map((c) => ({ value: c, label: c }));
// Suggestions for the ad-hoc "Add sample" control (free text / custom allowed).
const COMMON_SAMPLE_TYPES = ['BLOOD', 'SERUM', 'PLASMA', 'URINE', 'STOOL', 'SWAB', 'SEMEN', 'SPUTUM', 'CSF', 'OTHER'];
// Standard rejection reasons (sample sent back for recollection).
const REJECT_REASONS = [
  { value: 'WRONG_TUBE', label: 'Wrong tube / container' },
  { value: 'INSUFFICIENT', label: 'Insufficient quantity' },
  { value: 'CLOTTED', label: 'Clotted' },
  { value: 'HAEMOLYSED', label: 'Haemolysed' },
  { value: 'LEAKING', label: 'Leaking / damaged' },
  { value: 'OTHER', label: 'Other' },
];
const sampleLabel = (s: string) => s.split('_').join(' ');
const normType = (s: string) => s.trim().toUpperCase().replace(/\s+/g, '_');
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

// Map a cap-colour name to a CSS colour for the chip dot; unknown names pass
// through (CSS named colours work), falling back to grey.
function capColourCss(name?: string | null): string {
  if (!name) return '#cbd5e1';
  const key = name.trim().toLowerCase();
  const map: Record<string, string> = { gold: '#d4af37', 'light blue': '#7dd3fc', grey: '#9ca3af', gray: '#9ca3af', purple: '#a855f7', lavender: '#c4b5fd' };
  return map[key] ?? key.replace(/\s+/g, '');
}

export function CollectionPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const mayCancel = canCancel(user?.role);
  const [detail, setDetail] = useState<QueueItem | null>(null);
  const [inputs, setInputs] = useState<Record<string, { at: string; condition: string; remarks: string }>>({});
  const [labelSample, setLabelSample] = useState<Sample | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [staged, setStaged] = useState<string[]>([]); // ad-hoc sample types to add
  const [newType, setNewType] = useState('');
  const [rejectSample, setRejectSample] = useState<Sample | null>(null);
  const [rejectReason, setRejectReason] = useState('WRONG_TUBE');
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [view, setView] = useState<'pending' | 'history'>('pending');
  // Multi-sample collection: pick several uncollected samples, then collect them
  // as one shared tube (one serial) or separately (own serials).
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState({ at: nowLocal(), condition: 'Good', remarks: '' });
  const [batchResult, setBatchResult] = useState<{ collected: number; failed: number; failedIds: string[] } | null>(null);

  const list = useServerPaged<QueueItem>(['collection'], '/workflow/collection');

  // Refresh every queue a collect/add-sample can shift (list rows + Lab Work badges).
  const invalidateQueues = () => {
    for (const key of [['collection'], ['worklist']]) qc.invalidateQueries({ queryKey: key });
  };

  const input = (id: string) => inputs[id] ?? { at: nowLocal(), condition: 'Good', remarks: '' };
  const setInput = (id: string, patch: Partial<{ at: string; condition: string; remarks: string }>) =>
    setInputs((m) => ({ ...m, [id]: { ...input(id), ...patch } }));

  const collect = useMutation({
    mutationFn: (s: Sample) => {
      const inp = input(s.id);
      return unwrap<QueueItem>(
        api.post(`/workflow/samples/${s.id}/collect`, {
          collectedAt: new Date(inp.at).toISOString(),
          condition: inp.condition || undefined,
          remarks: inp.remarks || undefined,
        }),
      );
    },
    // Collecting the last sample moves the test into Result Entry, so refresh the
    // worklist (and its Lab Work badge) too, not just the collection queue.
    onSuccess: (row) => { setDetail(row); invalidateQueues(); },
  });

  // ---- Multi-sample collection ----
  const uncollected = detail?.samples.filter((s) => !s.collected) ?? [];
  const allSelected = uncollected.length > 0 && uncollected.every((s) => selected.has(s.id));
  const toggleSel = (id: string) => setSelected((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(uncollected.map((s) => s.id)));
  const bulkBody = () => ({ collectedAt: new Date(bulk.at).toISOString(), condition: bulk.condition || undefined, remarks: bulk.remarks || undefined });

  // Shared tube: one server call, one serial for every selected sample.
  const collectGroup = useMutation({
    mutationFn: () => unwrap<{ serial: string; collected: number }>(api.post('/workflow/samples/collect-group', { sampleIds: [...selected], ...bulkBody() })),
    onSuccess: (res) => { setSelected(new Set()); setBatchResult(null); setDetail(null); invalidateQueues(); alert(`Collected ${res.collected} sample(s) as one tube · serial ${res.serial}`); },
  });

  // Separate tubes: each selected sample collected on its own (own serial).
  // Partial failures are summarised and can be retried.
  const [separating, setSeparating] = useState(false);
  const collectSeparately = async (ids: string[]) => {
    setSeparating(true);
    const body = bulkBody();
    const results = await Promise.allSettled(ids.map((id) => unwrap<QueueItem>(api.post(`/workflow/samples/${id}/collect`, body))));
    const failedIds = ids.filter((_, i) => results[i].status === 'rejected');
    const lastOk = [...results].reverse().find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<QueueItem> | undefined;
    setSeparating(false);
    invalidateQueues();
    if (lastOk) setDetail(lastOk.value);
    setSelected(new Set(failedIds));
    if (failedIds.length === 0) { setBatchResult(null); setDetail(null); }
    else setBatchResult({ collected: ids.length - failedIds.length, failed: failedIds.length, failedIds });
  };

  // Advance a PENDING test whose samples are already all collected (e.g. after a
  // send-back) into Result Entry. Reuses the item-level collect transition, which
  // moves PENDING → COLLECTED without re-collecting when nothing is pending.
  const advance = useMutation({
    mutationFn: () => unwrap(api.post(`/workflow/items/${detail!.id}/collect`, {})),
    onSuccess: () => { setDetail(null); invalidateQueues(); },
  });

  // Reject a collected sample → it returns to Collection for recollection.
  const reject = useMutation({
    mutationFn: () => unwrap<QueueItem>(api.post(`/workflow/samples/${rejectSample!.id}/reject`, { reason: rejectReason, remarks: rejectRemarks || undefined })),
    onSuccess: (row) => { setDetail(row); setRejectSample(null); setRejectRemarks(''); setRejectReason('WRONG_TUBE'); invalidateQueues(); },
  });

  const stageType = () => {
    const t = normType(newType);
    if (!t) return;
    setStaged((s) => (s.includes(t) ? s : [...s, t]));
    setNewType('');
  };

  const addSamples = useMutation({
    mutationFn: () => unwrap<QueueItem>(api.post(`/workflow/items/${detail!.id}/samples`, { sampleTypes: staged })),
    onSuccess: (row) => { setDetail(row); setStaged([]); setNewType(''); invalidateQueues(); },
  });

  const printLabel = (s: Sample) => {
    setLabelSample(s);
    setTimeout(() => {
      document.body.classList.add('lx-printing-label');
      window.print();
      document.body.classList.remove('lx-printing-label');
    }, 60);
  };

  const columns: Column<QueueItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.patientName}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoiceNumber ?? i.visitNumber}</div></> },
    { key: 'test', header: 'Test', render: (i) => <>{i.testName}{i.number && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.number}</div>}</> },
    { key: 'samples', header: 'Samples', render: (i) => <span className={`lx-badge ${i.samplesCollected >= i.samplesTotal && i.samplesTotal > 0 ? 'lx-badge-success' : 'lx-badge-info'}`}>{i.samplesCollected} / {i.samplesTotal} collected</span> },
    { key: 'status', header: 'Stage', render: (i) => <WorkflowStatusBadge status={i.status} /> },
  ];

  return (
    <>
      <div className="lx-tabs" role="tablist" aria-label="Collection view">
        <button type="button" role="tab" aria-selected={view === 'pending'} className={`lx-tab ${view === 'pending' ? 'active' : ''}`} onClick={() => setView('pending')}>
          <i className="bi bi-droplet-half" /> Pending
        </button>
        <button type="button" role="tab" aria-selected={view === 'history'} className={`lx-tab ${view === 'history' ? 'active' : ''}`} onClick={() => setView('history')}>
          <i className="bi bi-clock-history" /> History
        </button>
      </div>

      {view === 'history' ? (
        <CollectionHistory />
      ) : (
        <>
      <ListLayout
        head={
          <>
            <PageHeader title="Sample Collection" subtitle="Collect each required sample — partial collection is allowed" />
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
            onRowClick={(i) => { setInputs({}); setStaged([]); setNewType(''); setSelected(new Set()); setBatchResult(null); setBulk({ at: nowLocal(), condition: 'Good', remarks: '' }); setDetail(i); }}
            empty={{ icon: 'bi-droplet', title: 'Collection queue is clear', hint: 'New orders will appear here.' }}
          />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={620}
        icon="bi-droplet-half"
        title={detail?.testName ?? ''}
        actions={
          mayCancel && detail ? (
            <button
              type="button"
              className="lx-icon-btn danger"
              title="Cancel this test"
              aria-label={`Cancel ${detail.testName}`}
              onClick={() =>
                setCancelTarget({
                  kind: 'item',
                  id: detail.id,
                  label: detail.testName,
                  refundPaise: Math.max(0, detail.price - detail.balance),
                  flagged: detail.samplesCollected > 0,
                })
              }
            >
              <i className="bi bi-x-circle" />
            </button>
          ) : null
        }
      >
        {detail && (
          <>
            <DetailGrid>
              <DetailField label="Patient">{detail.patientName}</DetailField>
              <DetailField label="Test ID">{detail.number ?? '—'}</DetailField>
              <DetailField label="Mobile">{detail.patientMobile}</DetailField>
              <DetailField label={detail.invoiceNumber ? 'Invoice' : 'Visit'}>{detail.invoiceNumber ?? detail.visitNumber}</DetailField>
              <DetailField label="Entry time">{detail.invoiceCreatedAt ? dateTime(detail.invoiceCreatedAt) : '—'}</DetailField>
              <DetailField label="Progress" span>
                <span className={`lx-badge ${detail.samplesCollected >= detail.samplesTotal ? 'lx-badge-success' : 'lx-badge-info'}`}>
                  {detail.samplesCollected} of {detail.samplesTotal} samples collected
                </span>
                {detail.movedToResultEntry && <span className="lx-badge lx-badge-teal ms-2">Moved to Result Entry</span>}
              </DetailField>
            </DetailGrid>

            {/* All required samples collected but still PENDING (e.g. sent back
                from Result Entry) — let staff move it forward without re-collecting. */}
            {detail.status === 'PENDING' && detail.samplesTotal > 0 && detail.samplesCollected >= detail.samplesTotal && (
              <div className="lx-detail-section">
                <Button onClick={() => advance.mutate()} disabled={advance.isPending}>
                  <i className="bi bi-arrow-right-circle me-1" /> {advance.isPending ? 'Moving…' : 'Move to Result Entry'}
                </Button>
                <p className="lx-page-sub mt-1 mb-0">All required samples are collected — move this test forward.</p>
              </div>
            )}

            <div className="lx-detail-section">
              <h3 className="lx-detail-section-title">Required samples</h3>

              {/* Multi-select bulk collection — shared tube (one serial) or separate. */}
              {uncollected.length > 1 && (
                <div className="lx-card lx-card-pad mb-2">
                  <div className="form-check mb-2">
                    <input className="form-check-input" type="checkbox" id="lx-select-all" checked={allSelected} onChange={toggleAll} />
                    <label className="form-check-label fw-semibold" htmlFor="lx-select-all">Select all uncollected ({uncollected.length})</label>
                  </div>
                  {selected.size > 0 && (
                    <>
                      <div className="d-flex gap-2 flex-wrap mb-2">
                        <div className="lx-field" style={{ minWidth: 180 }}>
                          <label className="form-label fw-semibold mb-1">Collection time</label>
                          <input type="datetime-local" className="form-control form-control-sm" value={bulk.at} onChange={(e) => setBulk({ ...bulk, at: e.target.value })} />
                        </div>
                        <div className="lx-field" style={{ minWidth: 150 }}>
                          <label className="form-label fw-semibold mb-1">Condition</label>
                          <SearchableSelect value={bulk.condition} onChange={(v) => setBulk({ ...bulk, condition: v })} options={CONDITIONS} />
                        </div>
                        <div className="lx-field" style={{ flex: 1, minWidth: 160 }}>
                          <label className="form-label fw-semibold mb-1">Remarks</label>
                          <input className="form-control form-control-sm" value={bulk.remarks} onChange={(e) => setBulk({ ...bulk, remarks: e.target.value })} placeholder="optional" />
                        </div>
                      </div>
                      <div className="d-flex gap-2 flex-wrap">
                        <Button size="sm" disabled={collectGroup.isPending} onClick={() => collectGroup.mutate()}>
                          <i className="bi bi-collection me-1" /> {collectGroup.isPending ? 'Collecting…' : `Collect ${selected.size} as one tube (shared serial)`}
                        </Button>
                        <Button size="sm" variant="outline-primary" disabled={separating} onClick={() => collectSeparately([...selected])}>
                          <i className="bi bi-droplet-half me-1" /> {separating ? 'Collecting…' : `Collect ${selected.size} separately (own serials)`}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {batchResult && (
                <div className="lx-card lx-card-pad mb-2" style={{ borderColor: 'var(--lx-warning, #f59e0b)' }}>
                  <div className="mb-2"><i className="bi bi-exclamation-triangle text-warning me-1" /> <strong>{batchResult.collected} collected, {batchResult.failed} failed.</strong></div>
                  <Button size="sm" variant="outline-danger" disabled={separating} onClick={() => collectSeparately(batchResult.failedIds)}>
                    <i className="bi bi-arrow-clockwise me-1" /> Retry {batchResult.failed} failed
                  </Button>
                </div>
              )}

              <div className="lx-sample-list">
                {detail.samples.map((s) => (
                  <div key={s.id} className={`lx-sample-card ${s.collected ? 'collected' : ''}`}>
                    <div className="lx-sample-head">
                      {!s.collected && (
                        <input type="checkbox" className="form-check-input me-1" aria-label={`Select ${sampleLabel(s.sampleType)}`} checked={selected.has(s.id)} onChange={() => toggleSel(s.id)} />
                      )}
                      <span className="lx-badge lx-badge-info">{sampleLabel(s.sampleType)}</span>
                      {s.containerName && (
                        <span className="lx-badge" title={[s.additive, s.volume].filter(Boolean).join(' · ')} style={{ background: 'var(--lx-surface-2)', color: 'var(--lx-text)' }}>
                          <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', marginRight: 6, verticalAlign: 'middle', background: capColourCss(s.capColour), border: '1px solid rgba(0,0,0,.2)' }} />
                          {s.containerName}
                        </span>
                      )}
                      {s.collected
                        ? <span className="lx-badge lx-badge-success"><i className="bi bi-check-circle me-1" />Collected</span>
                        : <span className="lx-badge lx-badge-muted">Pending</span>}
                      {!!s.rejectedCount && <span className="lx-badge lx-badge-warning" title="Recollected after rejection">Recollected ×{s.rejectedCount}</span>}
                    </div>

                    {s.collected ? (
                      <>
                        <DetailGrid>
                          <DetailField label="Collection ID"><strong>{s.number ?? '—'}</strong></DetailField>
                          <DetailField label="Serial">{s.serial || '—'}</DetailField>
                          <DetailField label="Condition">{s.condition || '—'}</DetailField>
                          <DetailField label="Collected at">{s.collectedAt ? dateTime(s.collectedAt) : '—'}</DetailField>
                          <DetailField label="Collected by">{s.collectedByName || '—'}</DetailField>
                          {s.remarks ? <DetailField label="Remarks" span>{s.remarks}</DetailField> : null}
                        </DetailGrid>
                        <div className="mt-2 d-flex gap-2">
                          <Button size="sm" variant="outline-primary" onClick={() => printLabel(s)}>
                            <i className="bi bi-upc-scan me-1" /> Print label
                          </Button>
                          <Button size="sm" variant="outline-danger" onClick={() => setRejectSample(s)}>
                            <i className="bi bi-x-octagon me-1" /> Reject / recollect
                          </Button>
                        </div>
                      </>
                    ) : (
                      <div className="lx-sample-form">
                        <div className="lx-field">
                          <label className="form-label fw-semibold">Collection date &amp; time</label>
                          <input type="datetime-local" className="form-control form-control-sm" value={input(s.id).at} onChange={(e) => setInput(s.id, { at: e.target.value })} />
                        </div>
                        <div className="lx-field">
                          <label className="form-label fw-semibold">Sample condition</label>
                          <SearchableSelect value={input(s.id).condition} onChange={(v) => setInput(s.id, { condition: v })} options={CONDITIONS} />
                        </div>
                        <div className="lx-field lx-span-all">
                          <label className="form-label fw-semibold">Remarks <span className="text-muted">(optional)</span></label>
                          <input className="form-control form-control-sm" value={input(s.id).remarks} onChange={(e) => setInput(s.id, { remarks: e.target.value })} placeholder="e.g. second draw" />
                        </div>
                        <div className="lx-span-all">
                          <Button size="sm" onClick={() => collect.mutate(s)} disabled={collect.isPending}>
                            <i className="bi bi-droplet-half me-1" /> {collect.isPending ? 'Collecting…' : 'Collect sample'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Ad-hoc samples: add anything collected beyond the predefined set. */}
            <div className="lx-detail-section">
              <h3 className="lx-detail-section-title">Add sample</h3>
              <p className="lx-page-sub">
                Collected something beyond the predefined samples? Add it here — blood, urine, semen, swab, or a custom type.
              </p>
              <div className="d-flex gap-2">
                <input
                  list="lx-sample-types"
                  className="form-control form-control-sm"
                  placeholder="Type or pick a sample type"
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); stageType(); } }}
                />
                <Button size="sm" variant="outline-primary" style={{ whiteSpace: 'nowrap' }} onClick={stageType} disabled={!newType.trim()}>
                  <i className="bi bi-plus-lg me-1" /> Add type
                </Button>
              </div>
              <datalist id="lx-sample-types">
                {COMMON_SAMPLE_TYPES.map((t) => <option key={t} value={sampleLabel(t)} />)}
              </datalist>
              {staged.length > 0 && (
                <>
                  <div className="mt-2 d-flex gap-2 flex-wrap">
                    {staged.map((t) => (
                      <span key={t} className="lx-badge lx-badge-info">
                        {sampleLabel(t)}
                        <button
                          type="button"
                          className="btn-close btn-close-sm ms-2"
                          style={{ fontSize: '.5rem' }}
                          aria-label={`Remove ${sampleLabel(t)}`}
                          onClick={() => setStaged((s) => s.filter((x) => x !== t))}
                        />
                      </span>
                    ))}
                  </div>
                  <Button size="sm" className="mt-2" onClick={() => addSamples.mutate()} disabled={addSamples.isPending}>
                    <i className="bi bi-droplet-half me-1" /> {addSamples.isPending ? 'Adding…' : `Add ${staged.length} sample${staged.length > 1 ? 's' : ''}`}
                  </Button>
                </>
              )}
            </div>

            {/* Print-only tube label (shown only while printing). */}
            {labelSample && (
              <div className="lx-print-label">
                <div className="lx-label">
                  <div className="lx-label-name">{detail.patientName}</div>
                  <div className="lx-label-serial">{labelSample.number ?? labelSample.serial}</div>
                  <div className="lx-label-row"><span>{sampleLabel(labelSample.sampleType)}</span><span>{detail.testName}</span></div>
                  <div className="lx-label-row"><span>{labelSample.serial ?? ''}</span><span>{detail.number ?? ''}</span></div>
                  <div className="lx-label-row"><span>{detail.invoiceNumber ?? detail.visitNumber}</span><span>{labelSample.collectedAt ? dateTime(labelSample.collectedAt) : ''}</span></div>
                </div>
              </div>
            )}
          </>
        )}
      </Drawer>

      <CancelDrawer
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onDone={() => {
          setCancelTarget(null);
          setDetail(null);
          qc.invalidateQueries({ queryKey: ['collection'] });
          qc.invalidateQueries({ queryKey: ['invoices'] });
          qc.invalidateQueries({ queryKey: ['visits'] });
        }}
      />

      {/* Reject a collected sample → recollection. */}
      <Drawer
        open={!!rejectSample}
        onClose={() => setRejectSample(null)}
        width={440}
        icon="bi-x-octagon"
        title={rejectSample ? `Reject ${sampleLabel(rejectSample.sampleType)} ${rejectSample.number ?? ''}`.trim() : ''}
        footer={
          <>
            <Button variant="light" className="border" onClick={() => setRejectSample(null)}>Cancel</Button>
            <Button variant="outline-danger" disabled={reject.isPending} onClick={() => reject.mutate()}>
              {reject.isPending ? 'Rejecting…' : 'Reject & recollect'}
            </Button>
          </>
        }
      >
        <p className="lx-page-sub">The sample returns to Collection for a fresh draw. A new collection ID and label are issued on recollection; results already entered are kept.</p>
        <label className="form-label fw-semibold">Reason</label>
        <SearchableSelect value={rejectReason} onChange={setRejectReason} options={REJECT_REASONS} />
        <label className="form-label fw-semibold mt-3">Remarks <span className="text-muted">(optional)</span></label>
        <input className="form-control form-control-sm" value={rejectRemarks} onChange={(e) => setRejectRemarks(e.target.value)} placeholder="e.g. clotted on arrival" />
      </Drawer>
        </>
      )}
    </>
  );
}
