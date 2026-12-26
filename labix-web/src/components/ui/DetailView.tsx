import { ReactNode } from 'react';

// Shared read-only detail body for drawer detail views. Keeps label/value
// pairs aligned and spaced identically across every list screen's drawer.
export function DetailGrid({ children }: { children: ReactNode }) {
  return <div className="lx-detail-grid">{children}</div>;
}

export function DetailField({ label, span, children }: { label: string; span?: boolean; children: ReactNode }) {
  return (
    <div className={'lx-detail-field' + (span ? ' lx-detail-span' : '')}>
      <span className="lx-detail-label">{label}</span>
      <span className="lx-detail-value">{children ?? '—'}</span>
    </div>
  );
}
