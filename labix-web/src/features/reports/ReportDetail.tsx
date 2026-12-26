import { useQuery } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import type { ReportData } from '../../domain/types';
import { Loader } from '../../components/ui/Loader';
import { ReportDocument } from './ReportDocument';

// Rendered report + print action. Self-fetching so it can be reused by the
// route page and the list drawer.
export function ReportDetail({ invoiceId }: { invoiceId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['report', invoiceId],
    queryFn: () => unwrap<ReportData>(api.get(`/reports/invoice/${invoiceId}`)),
    enabled: !!invoiceId,
  });

  if (isLoading) return <Loader />;
  if (isError || !data) return <div className="lx-empty">Report not found.</div>;

  return (
    <div>
      <div className="d-flex justify-content-end align-items-center mb-3 lx-no-print flex-wrap gap-2">
        {data.locked && (
          <span className="lx-badge lx-badge-warning">
            <i className="bi bi-lock-fill me-1" /> Unpaid — preview only
          </span>
        )}
        <Button onClick={() => window.print()}>
          <i className="bi bi-printer me-1" /> Print / Save A4
        </Button>
      </div>
      <ReportDocument data={data} />
    </div>
  );
}
