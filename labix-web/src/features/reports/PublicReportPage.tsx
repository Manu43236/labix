import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import type { ReportData } from '../../domain/types';
import { Loader } from '../../components/ui/Loader';
import { ReportDocument } from './ReportDocument';

// Public shareable report — the API blocks this until the invoice is fully paid.
export function PublicReportPage() {
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-report', token],
    queryFn: () => unwrap<ReportData>(api.get(`/reports/public/${token}`)),
    enabled: !!token,
    retry: false,
  });

  if (isLoading) return <Loader full />;

  if (error || !data) {
    const msg = errMessage(error);
    const locked = /locked|paid/i.test(msg);
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--lx-bg)', padding: '2rem' }}>
        <div className="lx-card lx-card-pad text-center" style={{ maxWidth: 420 }}>
          <i className={`bi ${locked ? 'bi-lock-fill' : 'bi-exclamation-circle'}`} style={{ fontSize: '2.5rem', color: locked ? 'var(--lx-warning)' : 'var(--lx-danger)' }} />
          <h2 style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.2rem', marginTop: '.75rem' }}>
            {locked ? 'Report Locked' : 'Report Unavailable'}
          </h2>
          <p className="text-muted mb-0">{msg}</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: 'var(--lx-bg)', minHeight: '100vh', padding: '1.5rem 1rem' }}>
      <div className="d-flex justify-content-end mb-3 lx-no-print" style={{ maxWidth: '210mm', margin: '0 auto' }}>
        <Button onClick={() => window.print()}>
          <i className="bi bi-printer me-1" /> Print / Save A4
        </Button>
      </div>
      <ReportDocument data={data} />
    </div>
  );
}
