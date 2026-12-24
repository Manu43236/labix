import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button, Form } from 'react-bootstrap';
import { api, unwrapPaged } from '../../lib/api';
import { date, titleCase } from '../../lib/fmt';
import type { Patient } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { PatientFormModal } from './PatientFormModal';

export function PatientsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editPatient, setEditPatient] = useState<Patient | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['patients', search],
    queryFn: () => unwrapPaged<Patient>(api.get('/patients', { params: { search, limit: 50 } })),
    placeholderData: keepPreviousData,
  });

  const columns: Column<Patient>[] = [
    { key: 'name', header: 'Patient', primary: true, render: (p) => <strong style={{ color: 'var(--lx-navy)' }}>{p.name}</strong> },
    { key: 'mobile', header: 'Mobile', render: (p) => p.mobile },
    { key: 'gender', header: 'Gender', render: (p) => titleCase(p.gender) },
    { key: 'age', header: 'Age', render: (p) => `${p.age} yrs` },
    { key: 'created', header: 'Registered', render: (p) => date(p.createdAt) },
    {
      key: 'action',
      header: '',
      render: (p) => (
        <div className="d-flex gap-2 justify-content-end">
          <Button
            size="sm"
            variant="light"
            className="border"
            title="Edit patient"
            onClick={(e) => { e.stopPropagation(); setEditPatient(p); }}
          >
            <i className="bi bi-pencil" />
          </Button>
          <Button
            size="sm"
            variant="outline-primary"
            title="New invoice"
            onClick={(e) => { e.stopPropagation(); navigate('/invoices', { state: { newInvoiceFor: p } }); }}
          >
            <i className="bi bi-receipt" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Patients"
        subtitle="Register and find patients by mobile"
        actions={
          <>
            <Form.Control
              placeholder="Search name or mobile…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ maxWidth: 240 }}
            />
            <Button onClick={() => setShowForm(true)}>
              <i className="bi bi-person-plus me-1" /> Register
            </Button>
          </>
        }
      />
      {isLoading ? (
        <Loader />
      ) : (
        <DataView
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(p) => p.id}
          empty={{ icon: 'bi-people', title: 'No patients found', hint: 'Register your first patient to begin.' }}
        />
      )}
      <PatientFormModal show={showForm} onClose={() => setShowForm(false)} />
      <PatientFormModal show={!!editPatient} editPatient={editPatient} onClose={() => setEditPatient(null)} />
    </>
  );
}
