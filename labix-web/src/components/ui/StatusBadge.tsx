import type { InvoiceStatus, WorkflowStatus } from '../../domain/types';
import { titleCase } from '../../lib/fmt';

const INVOICE_CLASS: Record<InvoiceStatus, string> = {
  UNPAID: 'lx-badge-danger',
  PARTIAL: 'lx-badge-warning',
  PAID: 'lx-badge-success',
  CANCELLED: 'lx-badge-muted',
};

const WORKFLOW_CLASS: Record<WorkflowStatus, string> = {
  PENDING: 'lx-badge-muted',
  COLLECTED: 'lx-badge-info',
  RECEIVED: 'lx-badge-info',
  IN_PROGRESS: 'lx-badge-warning',
  RESULTED: 'lx-badge-teal',
  VERIFIED: 'lx-badge-success',
};

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={`lx-badge ${INVOICE_CLASS[status]}`}>{titleCase(status)}</span>;
}

export function WorkflowStatusBadge({ status }: { status: WorkflowStatus }) {
  return <span className={`lx-badge ${WORKFLOW_CLASS[status]}`}>{titleCase(status)}</span>;
}
