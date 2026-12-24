import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import type { ReportData } from '../../domain/types';
import { Loader } from '../../components/ui/Loader';
import { ReportDocument } from './ReportDocument';

export function ReportViewPage() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const navigate = useNavigate();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['report', invoiceId],
    queryFn: () => unwrap<ReportData>(api.get(`/reports/invoice/${invoiceId}`)),
    enabled: !!invoiceId,
  });

  if (isLoading) return <Loader full />;
  if (isError || !data) return <div className="lx-empty">Report not found.</div>;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3 lx-no-print flex-wrap gap-2">
        <Button variant="light" className="border" onClick={() => navigate(-1)}>
          <i className="bi bi-arrow-left me-1" /> Back
        </Button>
        <div className="d-flex align-items-center gap-2">
          {data.locked && (
            <span className="lx-badge lx-badge-warning">
              <i className="bi bi-lock-fill me-1" /> Unpaid — preview only
            </span>
          )}
          <Button onClick={() => window.print()}>
            <i className="bi bi-printer me-1" /> Print / Save A4
          </Button>
        </div>
      </div>
      <ReportDocument data={data} />
    </div>
  );
}
