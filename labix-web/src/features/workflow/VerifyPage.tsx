import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';

interface VerifyItem {
  id: string;
  testName: string;
  resultValue?: string | null;
  resultUnit?: string | null;
  refRange?: string | null;
  resultFlag?: string | null;
  invoice: { number: string; patient: { name: string; age: number; gender: string } };
  enteredBy?: { name: string } | null;
}

const FLAG_CLASS: Record<string, string> = { H: 'lx-badge-danger', L: 'lx-badge-warning', N: 'lx-badge-success' };
const FLAG_LABEL: Record<string, string> = { H: 'High', L: 'Low', N: 'Normal' };

function resultCell(i: VerifyItem) {
  return (
    <span>
      <strong>{i.resultValue}</strong> {i.resultUnit}
      {i.resultFlag && i.resultFlag !== 'N' && <span className={`lx-badge ${FLAG_CLASS[i.resultFlag]} ms-2`}>{i.resultFlag}</span>}
    </span>
  );
}

export function VerifyPage() {
  const qc = useQueryClient();
  const [detail, setDetail] = useState<VerifyItem | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['verify-queue'],
    queryFn: () => unwrap<VerifyItem[]>(api.get('/workflow/verify-queue')),
  });

  const verify = useMutation({
    mutationFn: (itemId: string) => unwrap(api.post(`/workflow/items/${itemId}/verify`)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['verify-queue'] }); setDetail(null); },
  });

  const columns: Column<VerifyItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.invoice.patient.name}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoice.number}</div></> },
    { key: 'test', header: 'Test', render: (i) => i.testName },
    { key: 'result', header: 'Result', render: resultCell },
    { key: 'ref', header: 'Reference', render: (i) => i.refRange || '—' },
    { key: 'by', header: 'Entered By', render: (i) => i.enteredBy?.name ?? '—' },
  ];

  return (
    <>
      <PageHeader title="Verification" subtitle="Approve results before they appear on reports" />
      {isLoading ? (
        <Loader />
      ) : (
        <DataView
          columns={columns}
          rows={data ?? []}
          rowKey={(i) => i.id}
          onRowClick={(i) => setDetail(i)}
          empty={{ icon: 'bi-patch-check', title: 'Nothing to verify', hint: 'Entered results will appear here.' }}
        />
      )}

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        icon="bi-patch-check"
        title={detail?.testName ?? ''}
        footer={
          detail ? (
            <Button variant="outline-primary" onClick={() => verify.mutate(detail.id)} disabled={verify.isPending}>
              <i className="bi bi-patch-check me-1" /> {verify.isPending ? 'Verifying…' : 'Verify Result'}
            </Button>
          ) : null
        }
      >
        {detail && (
          <DetailGrid>
            <DetailField label="Patient">{detail.invoice.patient.name}</DetailField>
            <DetailField label="Invoice">{detail.invoice.number}</DetailField>
            <DetailField label="Result">{resultCell(detail)}</DetailField>
            <DetailField label="Reference">{detail.refRange || '—'}</DetailField>
            <DetailField label="Flag">{detail.resultFlag ? FLAG_LABEL[detail.resultFlag] ?? detail.resultFlag : '—'}</DetailField>
            <DetailField label="Entered by">{detail.enteredBy?.name ?? '—'}</DetailField>
          </DetailGrid>
        )}
      </Drawer>
    </>
  );
}
