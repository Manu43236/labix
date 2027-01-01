import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, unwrap } from '../../lib/api';
import { dateTime, titleCase } from '../../lib/fmt';
import { useAuth } from '../../auth/AuthContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListLayout } from '../../components/ui/ListLayout';

interface HistoryRow {
  id: string;
  number: string | null; // COL-<lab>-<seq>
  serial: string | null;
  sampleType: string;
  containerName: string | null;
  condition: string | null;
  collectedAt: string | null;
  collectedByName: string | null;
  testName: string;
  patientName: string;
  patientMobile: string;
  invoiceNumber: string | null;
  visitNumber: string | null;
  rejectedCount: number;
}

interface HistoryResponse {
  items: HistoryRow[];
  samplesCount: number;
  patientsCount: number;
}

const todayStr = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

// Collected-sample history. A COLLECTOR is auto-scoped to their own collections
// by the server (no collector filter shown). ADMIN/MANAGER may filter by
// collector — options are derived from the loaded rows (no users endpoint).
export function CollectionHistory() {
  const { user } = useAuth();
  const canFilterCollector = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [collector, setCollector] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['collection-history', from, to],
    queryFn: () => unwrap<HistoryResponse>(api.get('/workflow/collection/history', { params: { from, to } })),
  });

  const collectors = useMemo(() => {
    const names = new Set((data?.items ?? []).map((r) => r.collectedByName).filter(Boolean) as string[]);
    return [...names].sort();
  }, [data]);

  const rows = useMemo(
    () => (data?.items ?? []).filter((r) => !collector || r.collectedByName === collector),
    [data, collector],
  );

  const patientsShown = useMemo(() => new Set(rows.map((r) => r.patientName)).size, [rows]);

  const columns: Column<HistoryRow>[] = [
    { key: 'patient', header: 'Patient', primary: true, render: (r) => <><strong>{r.patientName}</strong><div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{r.invoiceNumber ?? r.visitNumber}</div></> },
    { key: 'test', header: 'Test', render: (r) => <>{r.testName}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{titleCase(r.sampleType)}{r.containerName ? ` · ${r.containerName}` : ''}</div></> },
    { key: 'serial', header: 'Serial / ID', render: (r) => <>{r.serial || '—'}<div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{r.number}</div></> },
    { key: 'time', header: 'Collected', render: (r) => <>{r.collectedAt ? dateTime(r.collectedAt) : '—'}{r.collectedByName && <div className="text-muted" style={{ fontSize: 'var(--lx-text-xs)' }}>{r.collectedByName}</div>}</> },
  ];

  return (
    <ListLayout
      head={
        <>
          <PageHeader title="Collection History" subtitle={`${rows.length} sample${rows.length === 1 ? '' : 's'} · ${patientsShown} patient${patientsShown === 1 ? '' : 's'}`} />
          <div className="d-flex gap-2 flex-wrap align-items-end mb-2">
            <div className="lx-field">
              <label className="form-label fw-semibold mb-1">From</label>
              <input type="date" className="form-control form-control-sm" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="lx-field">
              <label className="form-label fw-semibold mb-1">To</label>
              <input type="date" className="form-control form-control-sm" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </div>
            {canFilterCollector && collectors.length > 0 && (
              <div className="lx-field">
                <label className="form-label fw-semibold mb-1">Collector</label>
                <select className="form-select form-select-sm" value={collector} onChange={(e) => setCollector(e.target.value)}>
                  <option value="">All collectors</option>
                  {collectors.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            )}
          </div>
        </>
      }
    >
      {isLoading ? (
        <Loader />
      ) : (
        <DataView
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={{ icon: 'bi-clock-history', title: 'No collections in this range', hint: 'Pick another date or collector.' }}
        />
      )}
    </ListLayout>
  );
}
