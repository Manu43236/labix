import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { api, unwrapPaged } from '../../lib/api';
import { date, titleCase } from '../../lib/fmt';
import type { Patient } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';
import { PatientFormModal } from './PatientFormModal';

export function PatientsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<Patient | null>(null);
  const [editPatient, setEditPatient] = useState<Patient | null>(null);

  useEffect(() => { setPage(1); }, [search, pageSize]);

  const { data, isLoading } = useQuery({
    queryKey: ['patients', search, page, pageSize],
    queryFn: () => unwrapPaged<Patient>(api.get('/patients', { params: { search, page, limit: pageSize } })),
    placeholderData: keepPreviousData,
  });

  const columns: Column<Patient>[] = [
    { key: 'name', header: 'Patient', primary: true, render: (p) => <strong style={{ color: 'var(--lx-navy)' }}>{p.name}</strong> },
    { key: 'mobile', header: 'Mobile', render: (p) => p.mobile },
    { key: 'gender', header: 'Gender', render: (p) => titleCase(p.gender) },
    { key: 'age', header: 'Age', render: (p) => `${p.age} yrs` },
    { key: 'created', header: 'Registered', render: (p) => date(p.createdAt) },
  ];

  return (
    <>
      <PageHeader
        title="Patients"
        subtitle="Register and find patients by mobile"
        actions={
          <Button onClick={() => setShowForm(true)}>
            <i className="bi bi-person-plus me-1" /> Register
          </Button>
        }
      />
      <ListToolbar search={search} onSearch={setSearch} placeholder="Search name or mobile…" />
      {isLoading ? (
        <Loader />
      ) : (
        <>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={data?.total ?? 0}
            onPage={setPage}
            onPageSize={setPageSize}
          />
          <DataView
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(p) => p.id}
            onRowClick={(p) => setDetail(p)}
            empty={{ icon: 'bi-people', title: 'No patients found', hint: 'Register your first patient to begin.' }}
          />
        </>
      )}

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        icon="bi-person"
        title={detail?.name ?? ''}
        actions={
          detail ? (
            <button type="button" className="lx-icon-btn" title="Edit patient" onClick={() => { const p = detail; setDetail(null); setEditPatient(p); }}>
              <i className="bi bi-pencil" />
            </button>
          ) : null
        }
        footer={
          detail ? (
            <Button onClick={() => { const p = detail; setDetail(null); navigate('/visits', { state: { newInvoiceFor: p } }); }}>
              <i className="bi bi-clipboard2-pulse me-1" /> New Visit
            </Button>
          ) : null
        }
      >
        {detail && (
          <DetailGrid>
            <DetailField label="Mobile">{detail.mobile}</DetailField>
            <DetailField label="Gender">{titleCase(detail.gender)}</DetailField>
            <DetailField label="Age">{detail.age} yrs</DetailField>
            <DetailField label="Registered">{date(detail.createdAt)}</DetailField>
            <DetailField label="Email">{detail.email || '—'}</DetailField>
            <DetailField label="Address" span>{detail.address || '—'}</DetailField>
          </DetailGrid>
        )}
      </Drawer>

      <PatientFormModal show={showForm} onClose={() => setShowForm(false)} />
      <PatientFormModal show={!!editPatient} editPatient={editPatient} onClose={() => setEditPatient(null)} />
    </>
  );
}
