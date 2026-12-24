import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';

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

export function VerifyPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['verify-queue'],
    queryFn: () => unwrap<VerifyItem[]>(api.get('/workflow/verify-queue')),
  });

  const verify = useMutation({
    mutationFn: (itemId: string) => unwrap(api.post(`/workflow/items/${itemId}/verify`)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['verify-queue'] }),
  });

  const columns: Column<VerifyItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.invoice.patient.name}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoice.number}</div></> },
    { key: 'test', header: 'Test', render: (i) => i.testName },
    {
      key: 'result',
      header: 'Result',
      render: (i) => (
        <span>
          <strong>{i.resultValue}</strong> {i.resultUnit}
          {i.resultFlag && i.resultFlag !== 'N' && <span className={`lx-badge ${FLAG_CLASS[i.resultFlag]} ms-2`}>{i.resultFlag}</span>}
        </span>
      ),
    },
    { key: 'ref', header: 'Reference', render: (i) => i.refRange || '—' },
    { key: 'by', header: 'Entered By', render: (i) => i.enteredBy?.name ?? '—' },
    {
      key: 'action',
      header: 'Action',
      render: (i) => (
        <Button size="sm" variant="outline-primary" onClick={() => verify.mutate(i.id)} disabled={verify.isPending}>
          <i className="bi bi-patch-check me-1" /> Verify
        </Button>
      ),
    },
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
          empty={{ icon: 'bi-patch-check', title: 'Nothing to verify', hint: 'Entered results will appear here.' }}
        />
      )}
    </>
  );
}
