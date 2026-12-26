import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { WorkflowStatusBadge } from '../../components/ui/StatusBadge';
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';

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
  const [detail, setDetail] = useState<QueueItem | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['collection'],
    queryFn: () => unwrap<QueueItem[]>(api.get('/workflow/collection')),
  });

  const act = useMutation({
    mutationFn: ({ itemId, action }: { itemId: string; action: 'collect' | 'receive' }) =>
      unwrap(api.post(`/workflow/items/${itemId}/${action}`)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['collection'] }); setDetail(null); },
  });

  const columns: Column<QueueItem>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (i) => <><strong>{i.patientName}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.invoiceNumber}</div></> },
    { key: 'test', header: 'Test', render: (i) => i.testName },
    { key: 'sample', header: 'Sample', render: (i) => <span className="lx-badge lx-badge-info">{i.sampleType || '—'}</span> },
    { key: 'status', header: 'Stage', render: (i) => <WorkflowStatusBadge status={i.status} /> },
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
          onRowClick={(i) => setDetail(i)}
          empty={{ icon: 'bi-droplet', title: 'Collection queue is clear', hint: 'New orders will appear here.' }}
        />
      )}

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        icon="bi-droplet-half"
        title={detail?.testName ?? ''}
        footer={
          detail ? (
            detail.status === 'PENDING' ? (
              <Button onClick={() => act.mutate({ itemId: detail.id, action: 'collect' })} disabled={act.isPending}>
                <i className="bi bi-droplet-half me-1" /> {act.isPending ? 'Saving…' : 'Collect Sample'}
              </Button>
            ) : (
              <Button variant="outline-primary" onClick={() => act.mutate({ itemId: detail.id, action: 'receive' })} disabled={act.isPending}>
                <i className="bi bi-box-arrow-in-down me-1" /> {act.isPending ? 'Saving…' : 'Receive at Lab'}
              </Button>
            )
          ) : null
        }
      >
        {detail && (
          <DetailGrid>
            <DetailField label="Patient">{detail.patientName}</DetailField>
            <DetailField label="Mobile">{detail.patientMobile}</DetailField>
            <DetailField label="Invoice">{detail.invoiceNumber}</DetailField>
            <DetailField label="Sample">{detail.sampleType || '—'}</DetailField>
            <DetailField label="Stage" span><WorkflowStatusBadge status={detail.status} /></DetailField>
          </DetailGrid>
        )}
      </Drawer>
    </>
  );
}
