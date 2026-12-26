import { useParams, useNavigate } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { ReportDetail } from './ReportDetail';

// Deep-link route. The list opens the same report in a drawer; this keeps
// /reports/:invoiceId working for shared links.
export function ReportViewPage() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const navigate = useNavigate();

  if (!invoiceId) return null;

  return (
    <div>
      <div className="d-flex mb-3 lx-no-print">
        <Button variant="light" className="border" onClick={() => navigate(-1)}>
          <i className="bi bi-arrow-left me-1" /> Back
        </Button>
      </div>
      <ReportDetail invoiceId={invoiceId} />
    </div>
  );
}
