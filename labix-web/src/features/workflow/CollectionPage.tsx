import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { WorkflowStatusBadge } from '../../components/ui/StatusBadge';

// Matches the flat shape returned by GET /workflow/collection (also consumed by mobile).
interface QueueItem {
  id: string;
  testName: string;
  status: 'PENDING' | 'COLLECTED';
  sampleType?: string | null;
  invoiceNumber: string;
  patientName: string;
  patientMobile: string;
}

export function CollectionPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['collection'],
    queryFn: () => unwrap<QueueItem[]>(api.get('/workflow/collection')),
  });

  const act = useMutation({
    mutationFn: ({ itemId, action }: { itemId: string; action: 'collect' | 'receive' }) =>
      unwrap(api.post(`/workflow/items/${itemId}/${action}`)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['collection'] }),
  });

  const columns: Column<QueueItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.patientName}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoiceNumber}</div></> },
    { key: 'test', header: 'Test', render: (i) => i.testName },
    { key: 'sample', header: 'Sample', render: (i) => <span className="lx-badge lx-badge-info">{i.sampleType || '—'}</span> },
    { key: 'status', header: 'Stage', render: (i) => <WorkflowStatusBadge status={i.status} /> },
    {
      key: 'action',
      header: 'Action',
      render: (i) =>
        i.status === 'PENDING' ? (
          <Button size="sm" onClick={() => act.mutate({ itemId: i.id, action: 'collect' })} disabled={act.isPending}>
            <i className="bi bi-droplet-half me-1" /> Collect
          </Button>
        ) : (
          <Button size="sm" variant="outline-primary" onClick={() => act.mutate({ itemId: i.id, action: 'receive' })} disabled={act.isPending}>
            <i className="bi bi-box-arrow-in-down me-1" /> Receive
          </Button>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="Sample Collection" subtitle="Collect samples and receive them at the lab" />
      {isLoading ? (
        <Loader />
      ) : (
        <DataView
          columns={columns}
          rows={data ?? []}
          rowKey={(i) => i.id}
          empty={{ icon: 'bi-droplet', title: 'Collection queue is clear', hint: 'New orders will appear here.' }}
        />
      )}
    </>
  );
}
