import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import type { ReportData } from '../../domain/types';
import { Loader } from '../../components/ui/Loader';
import { ReportDocument } from './ReportDocument';
import { useAuth, canSendReport } from '../../auth/AuthContext';

interface SendLink {
  link: string;
  waUrl: string;
  mobile: string;
  message: string;
}

// Rendered report + print/send actions. Self-fetching so it can be reused by the
// route page and the list drawer.
export function ReportDetail({ invoiceId }: { invoiceId: string }) {
  const { user } = useAuth();
  const maySend = canSendReport(user?.role);
  const [sent, setSent] = useState<SendLink | null>(null);
  const [copied, setCopied] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['report', invoiceId],
    queryFn: () => unwrap<ReportData>(api.get(`/reports/invoice/${invoiceId}`)),
    enabled: !!invoiceId,
  });

  // Prepare the WhatsApp link (server mints the token + records the send intent),
  // then open the patient's WhatsApp chat. No auto-send: staff taps send in WhatsApp.
  const send = useMutation({
    mutationFn: () => unwrap<SendLink>(api.post(`/reports/invoice/${invoiceId}/send`, {})),
    onSuccess: (res) => {
      setSent(res);
      setCopied(false);
      window.open(res.waUrl, '_blank', 'noopener');
    },
  });

  const copyLink = async () => {
    if (!sent) return;
    await navigator.clipboard.writeText(sent.link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (isLoading) return <Loader />;
  if (isError || !data) return <div className="lx-empty">Report not found.</div>;

  return (
    <div>
      <div className="d-flex justify-content-end align-items-center mb-3 lx-no-print flex-wrap gap-2">
        {data.locked ? (
          <span className="lx-badge lx-badge-warning">
            <i className="bi bi-lock-fill me-1" /> Unpaid — preview only (download locked)
          </span>
        ) : (
          // PDF / print is available only once the invoice is fully paid — no
          // exceptions, including Admin (the server keeps the data locked too).
          <Button onClick={() => window.print()}>
            <i className="bi bi-printer me-1" /> Print / Save A4
          </Button>
        )}

        {maySend && (
          <Button variant="success" disabled={send.isPending} onClick={() => send.mutate()}>
            <i className="bi bi-whatsapp me-1" /> {send.isPending ? 'Preparing…' : sent ? 'Resend' : 'Send on WhatsApp'}
          </Button>
        )}
      </div>

      {sent && (
        <div className="lx-card lx-card-pad mb-3 lx-no-print">
          <div className="lx-page-sub mb-2">
            <i className="bi bi-whatsapp text-success me-1" /> WhatsApp chat opened for <strong>+{sent.mobile}</strong>.
            Tap send there. If the number is wrong or the patient has no WhatsApp, copy the link and share it another way.
          </div>
          <div className="d-flex gap-2 align-items-center">
            <input readOnly value={sent.link} className="form-control form-control-sm" style={{ fontSize: 'var(--lx-text-xs)' }} />
            <Button size="sm" variant="outline-primary" style={{ whiteSpace: 'nowrap' }} onClick={copyLink}>
              <i className={`bi ${copied ? 'bi-check2' : 'bi-clipboard'} me-1`} />{copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>
      )}

      <ReportDocument data={data} />
    </div>
  );
}
