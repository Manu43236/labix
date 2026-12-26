import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { api, unwrap } from '../../lib/api';
import type { Tenant } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { TenantDetail } from './TenantDetail';

// Deep-link route. The list opens the same detail in a drawer; this keeps
// /tenants/:id working for shared links.
export function TenantDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data } = useQuery({
    queryKey: ['tenant', id],
    queryFn: () => unwrap<Tenant>(api.get(`/tenants/${id}`)),
    enabled: !!id,
  });

  if (!id) return null;

  return (
    <>
      <PageHeader
        title={data ? data.name : 'Lab'}
        subtitle={data ? `Lab code ${data.code}` : undefined}
        actions={
          <Link to="/tenants" className="btn btn-light border">
            <i className="bi bi-arrow-left me-1" /> Back
          </Link>
        }
      />
      <TenantDetail id={id} />
    </>
  );
}
