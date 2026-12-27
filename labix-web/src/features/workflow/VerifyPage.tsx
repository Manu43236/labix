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
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';
import { useServerPaged } from '../../lib/useServerPaged';
import { SendBackDrawer, ItemTarget } from './WorkflowActions';

interface SampleInfo { id: string; number?: string | null; sampleType: string; serial: string | null; collectedAt: string | null; containerName?: string | null; capColour?: string | null; container?: { name: string; capColour: string | null } | null }
interface ParamResult { id: string; name: string; value?: string | null; unit?: string | null; refRange?: string | null; flag?: string | null }

interface VerifyItem {
  id: string;
  number?: string | null; // TS-<lab>-<seq>
  testName: string;
  resultValue?: string | null;
  resultUnit?: string | null;
  refRange?: string | null;
  resultFlag?: string | null;
  paramResults?: ParamResult[];
  invoice: { number: string | null; visitNumber?: string | null; patient: { name: string; age: number; gender: string } };
  enteredBy?: { name: string } | null;
  samples?: SampleInfo[];
}

const sampleLabel = (s: string) => s.split('_').join(' ');

const FLAG_CLASS: Record<string, string> = { H: 'lx-badge-danger', L: 'lx-badge-warning', N: 'lx-badge-success', HH: 'lx-badge-danger', LL: 'lx-badge-danger' };
const FLAG_LABEL: Record<string, string> = { H: 'High', L: 'Low', N: 'Normal', HH: 'Critical High', LL: 'Critical Low' };
const isAbnormal = (f?: string | null) => !!f && f !== 'N';

function resultCell(i: VerifyItem) {
  if (i.paramResults && i.paramResults.length > 0) {
    const abn = i.paramResults.filter((p) => isAbnormal(p.flag)).length;
    return <span className="text-muted">{i.paramResults.length} parameters{abn > 0 && <span className="lx-badge lx-badge-danger ms-2">{abn} abnormal</span>}</span>;
  }
  return (
    <span>
      <strong>{i.resultValue}</strong> {i.resultUnit}
      {isAbnormal(i.resultFlag) && <span className={`lx-badge ${FLAG_CLASS[i.resultFlag!]} ms-2`}>{i.resultFlag}</span>}
    </span>
  );
}

export function VerifyPage() {
  const qc = useQueryClient();
  const [detail, setDetail] = useState<VerifyItem | null>(null);
  const [backTarget, setBackTarget] = useState<ItemTarget | null>(null);
  const list = useServerPaged<VerifyItem>(['verify-queue'], '/workflow/verify-queue');

  const verify = useMutation({
    mutationFn: (itemId: string) => unwrap(api.post(`/workflow/items/${itemId}/verify`)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['verify-queue'] }); qc.invalidateQueries({ queryKey: ['reports'] }); setDetail(null); },
  });

  const columns: Column<VerifyItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.invoice.patient.name}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoice.number ?? i.invoice.visitNumber}</div></> },
    { key: 'test', header: 'Test', render: (i) => <>{i.testName}{i.number && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.number}</div>}</> },
    { key: 'result', header: 'Result', render: resultCell },
    { key: 'ref', header: 'Reference', render: (i) => i.refRange || '—' },
    { key: 'by', header: 'Entered By', render: (i) => i.enteredBy?.name ?? '—' },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader title="Verification" subtitle="Approve results before they appear on reports" />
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
            onRowClick={(i) => setDetail(i)}
            empty={{ icon: 'bi-patch-check', title: 'Nothing to verify', hint: 'Entered results will appear here.' }}
          />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        icon="bi-patch-check"
        title={detail?.testName ?? ''}
        footer={
          detail ? (
            <>
              <Button variant="light" className="border" onClick={() => { setBackTarget({ id: detail.id, label: detail.testName }); setDetail(null); }} title="Return to Collection">
                <i className="bi bi-arrow-counterclockwise me-1" /> Send back
              </Button>
              <Button variant="outline-primary" onClick={() => verify.mutate(detail.id)} disabled={verify.isPending}>
                <i className="bi bi-patch-check me-1" /> {verify.isPending ? 'Verifying…' : 'Verify Result'}
              </Button>
            </>
          ) : null
        }
      >
        {detail && (
          <DetailGrid>
            <DetailField label="Patient">{detail.invoice.patient.name}</DetailField>
            <DetailField label={detail.invoice.number ? 'Invoice' : 'Visit'}>{detail.invoice.number ?? detail.invoice.visitNumber}</DetailField>
            {detail.paramResults && detail.paramResults.length > 0 ? (
              <DetailField label="Results" span>
                <table className="lx-table" style={{ width: '100%' }}>
                  <thead><tr><th>Parameter</th><th>Result</th><th>Unit</th><th>Reference</th></tr></thead>
                  <tbody>
                    {detail.paramResults.map((p) => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td className={isAbnormal(p.flag) ? 'fw-bold text-danger' : ''}>
                          {p.value}{isAbnormal(p.flag) && <span className={`lx-badge ${FLAG_CLASS[p.flag!]} ms-2`}>{p.flag}</span>}
                        </td>
                        <td>{p.unit ?? '—'}</td>
                        <td>{p.refRange ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DetailField>
            ) : (
              <>
                <DetailField label="Result">{resultCell(detail)}</DetailField>
                <DetailField label="Reference">{detail.refRange || '—'}</DetailField>
                <DetailField label="Flag">{detail.resultFlag ? FLAG_LABEL[detail.resultFlag] ?? detail.resultFlag : '—'}</DetailField>
              </>
            )}
            <DetailField label="Entered by">{detail.enteredBy?.name ?? '—'}</DetailField>
            {detail.samples?.length ? (
              <DetailField label="Samples" span>
                {detail.samples.map((s) => (
                  <div key={s.id} className="lx-sample-prov-row">
                    <span className="lx-badge lx-badge-info">{sampleLabel(s.sampleType)}</span>
                    {s.container?.name && <span className="text-muted">{s.container.name}</span>}
                    <strong>{s.number ?? s.serial ?? '—'}</strong>
                    <span className="text-muted">{s.collectedAt ? dateTime(s.collectedAt) : '—'}</span>
                  </div>
                ))}
              </DetailField>
            ) : null}
          </DetailGrid>
        )}
      </Drawer>

      <SendBackDrawer
        target={backTarget}
        onClose={() => setBackTarget(null)}
        onDone={() => qc.invalidateQueries({ queryKey: ['verify-queue'] })}
      />
    </>
  );
}
