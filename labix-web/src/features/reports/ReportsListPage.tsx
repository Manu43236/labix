import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button, Form } from 'react-bootstrap';
import { api, unwrapPaged } from '../../lib/api';
import { date } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { InvoiceStatusBadge } from '../../components/ui/StatusBadge';

export function ReportsListPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['report-invoices', search],
    queryFn: () => unwrapPaged<Invoice>(api.get('/invoices', { params: { search, limit: 50 } })),
    placeholderData: keepPreviousData,
  });

  const columns: Column<Invoice>[] = [
    { key: 'number', header: 'Invoice', primary: true, render: (i) => <strong style={{ color: 'var(--lx-navy)' }}>{i.number}</strong> },
    { key: 'patient', header: 'Patient', render: (i) => <>{i.patient.name}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{i.patient.mobile}</div></> },
    { key: 'date', header: 'Date', render: (i) => date(i.createdAt) },
    { key: 'status', header: 'Payment', render: (i) => <InvoiceStatusBadge status={i.status} /> },
    {
      key: 'action',
      header: '',
      hideOnCard: true,
      render: (i) => (
        <Button size="sm" variant="outline-primary" onClick={() => navigate(`/reports/${i.id}`)}>
          <i className="bi bi-file-earmark-medical me-1" /> Report
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="View and print patient reports"
        actions={
          <Form.Control placeholder="Search invoice or patient…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 260 }} />
        }
      />
      {isLoading ? (
        <Loader />
      ) : (
        <DataView
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(i) => i.id}
          onRowClick={(i) => navigate(`/reports/${i.id}`)}
          empty={{ icon: 'bi-file-earmark-medical', title: 'No reports yet', hint: 'Reports appear after invoices are created.' }}
        />
      )}
    </>
  );
}
