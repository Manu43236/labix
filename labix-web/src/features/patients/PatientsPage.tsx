import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { date, titleCase } from '../../lib/fmt';
import type { Patient } from '../../domain/types';
import { relationLabel } from '../../lib/relations';
import { useServerPaged } from '../../lib/useServerPaged';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';
import { PatientFormModal } from './PatientFormModal';

export function PatientsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<Patient | null>(null);
  const [editPatient, setEditPatient] = useState<Patient | null>(null);

  const list = useServerPaged<Patient>(['patients'], '/patients', { search });

  const columns: Column<Patient>[] = [
    {
      key: 'name',
      header: 'Patient',
      primary: true,
      render: (p) => (
        <>
          <strong style={{ color: 'var(--lx-navy)' }}>{p.name}</strong>
          <span className="lx-badge lx-badge-muted ms-2">{relationLabel(p.relation)}</span>
          {p.number && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{p.number}</div>}
        </>
      ),
    },
    { key: 'mobile', header: 'Mobile', render: (p) => p.mobile },
    { key: 'gender', header: 'Gender', render: (p) => titleCase(p.gender) },
    { key: 'age', header: 'Age', render: (p) => `${p.age} yrs` },
    { key: 'created', header: 'Registered', render: (p) => date(p.createdAt) },
  ];

  return (
    <>
      <ListLayout
        head={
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
            <ListToolbar
              search={search}
              onSearch={setSearch}
              placeholder="Search name, mobile or patient ID…"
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
            rowKey={(p) => p.id}
            onRowClick={(p) => setDetail(p)}
            empty={{ icon: 'bi-people', title: 'No patients found', hint: 'Register your first patient to begin.' }}
          />
        )}
      </ListLayout>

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
            <DetailField label="Patient ID">{detail.number || '—'}</DetailField>
            <DetailField label="Mobile">{detail.mobile}</DetailField>
            <DetailField label="Relation">{relationLabel(detail.relation)}</DetailField>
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
