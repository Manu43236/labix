import { ReactNode } from 'react';
import { EmptyState } from './EmptyState';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  // Primary column shown as the card title on mobile.
  primary?: boolean;
  // Hide this column from the mobile card view.
  hideOnCard?: boolean;
  thClass?: string;
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: { icon?: string; title: string; hint?: string };
}

// One source of truth → a desktop table and a mobile card list.
// Tables become cards below 768px per the responsive requirement.
export function DataView<T>({ columns, rows, rowKey, onRowClick, empty }: Props<T>) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={empty?.icon ?? 'bi-inbox'}
        title={empty?.title ?? 'Nothing here yet'}
        hint={empty?.hint}
      />
    );
  }

  const primary = columns.find((c) => c.primary) ?? columns[0];
  const rest = columns.filter((c) => c !== primary && !c.hideOnCard);

  return (
    <>
      {/* Desktop table */}
      <div className="lx-card lx-hide-mobile" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="lx-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className={c.thClass}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  style={onRowClick ? { cursor: 'pointer' } : undefined}
                >
                  {columns.map((c) => (
                    <td key={c.key}>{c.render(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile cards */}
      <div className="lx-card-list lx-show-mobile">
        {rows.map((row) => (
          <div
            key={rowKey(row)}
            className="lx-record-card"
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            style={onRowClick ? { cursor: 'pointer' } : undefined}
          >
            <div className="rc-row" style={{ borderBottom: '1px solid var(--lx-border)', marginBottom: 4, paddingBottom: 8 }}>
              <strong style={{ color: 'var(--lx-navy)' }}>{primary.render(row)}</strong>
            </div>
            {rest.map((c) => (
              <div className="rc-row" key={c.key}>
                <span className="rc-label">{c.header}</span>
                <span style={{ textAlign: 'right' }}>{c.render(row)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
