import { Spinner } from 'react-bootstrap';

export function Loader({ full, label }: { full?: boolean; label?: string }) {
  return (
    <div
      className="d-flex flex-column align-items-center justify-content-center text-muted gap-2"
      style={{ minHeight: full ? '60vh' : 160 }}
    >
      <Spinner animation="border" style={{ color: 'var(--lx-teal)' }} />
      {label && <div style={{ fontSize: 'var(--lx-text-sm)' }}>{label}</div>}
    </div>
  );
}
