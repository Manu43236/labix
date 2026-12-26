import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { api, unwrap } from '../../lib/api';
import { dateTime } from '../../lib/fmt';
import type { Invoice } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { InvoiceDetail } from './InvoiceDetail';

// Deep-link route. The list opens the same detail in a drawer; this keeps
// /invoices/:id working for shared links and the Report back-navigation.
export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: inv } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => unwrap<Invoice>(api.get(`/invoices/${id}`)),
    enabled: !!id,
  });

  if (!id) return null;

  return (
    <>
      <PageHeader
        title={inv ? (inv.number ? `Invoice ${inv.number}` : `Visit ${inv.visitNumber ?? ''}`) : 'Visit'}
        subtitle={inv ? `Raised ${dateTime(inv.createdAt)}${inv.createdBy ? ` · by ${inv.createdBy.name}` : ''}` : undefined}
        actions={
          <Button variant="light" className="border" onClick={() => navigate(inv?.number ? '/invoices' : '/visits')}>
            <i className="bi bi-arrow-left me-1" /> Back
          </Button>
        }
      />
      <InvoiceDetail id={id} />
    </>
  );
}
